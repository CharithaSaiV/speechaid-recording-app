# api/audio_api.py
from fastapi import APIRouter, Depends, HTTPException, status, UploadFile, File, Form
import datetime
import uuid
import os
from typing import List, Dict, Any, Optional
import asyncpg
from pydantic import BaseModel

# S3 related imports
import boto3
from botocore.exceptions import NoCredentialsError, ClientError
from dotenv import load_dotenv # Import load_dotenv

# Database import
from services.database import get_db_connection
from models import MessageResponse # Assuming MessageResponse is in models.py

# Load environment variables from .env file
import boto3
import os
from dotenv import load_dotenv
from botocore.config import Config
from botocore.exceptions import ClientError, NoCredentialsError
from typing import Optional

# Load environment variables
load_dotenv()

# S3 Configuration
AWS_ACCESS_KEY_ID = os.getenv('AWS_ACCESS_KEY_ID')
AWS_SECRET_ACCESS_KEY = os.getenv('AWS_SECRET_ACCESS_KEY')
AWS_REGION = os.getenv('AWS_REGION')
S3_BUCKET = os.getenv('S3_BUCKET')

s3_client = None
if AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY and AWS_REGION and S3_BUCKET:
    try:
        # Create a Config object with the correct signature version
        s3_config = Config(
            region_name=AWS_REGION,
            signature_version='s3v4'
        )

        # Initialize the S3 client with the explicit endpoint_url
        # This is the key change to fix SignatureDoesNotMatch errors
        s3_client = boto3.client(
            's3',
            config=s3_config,
            endpoint_url=f'https://s3.{AWS_REGION}.amazonaws.com', # Add this line
            aws_access_key_id=AWS_ACCESS_KEY_ID,
            aws_secret_access_key=AWS_SECRET_ACCESS_KEY
        )
        print(f"S3 client initialized successfully within audio_api for bucket: {S3_BUCKET}")
    except Exception as e:
        print(f"Error initializing S3 client within audio_api: {e}")
else:
    print("AWS S3 credentials or bucket name not fully set in audio_api. S3 upload/download functionality will be disabled.")

# The rest of your code remains the same as it correctly uses the global s3_client variable
# Helper class to mimic file-like object for boto3.upload_fileobj
class FileContent:
    def __init__(self, content: bytes):
        self._content = content
        self._position = 0

    def read(self, size: Optional[int] = -1) -> bytes:
        if size == -1:
            chunk = self._content[self._position:]
            self._position = len(self._content)
            return chunk
        else:
            chunk = self._content[self._position : self._position + size]
            self._position += len(chunk)
            return chunk

    def seek(self, offset: int, whence: int = 0):
        if whence == 0:
            self._position = offset
        elif whence == 1:
            self._position += offset
        elif whence == 2:
            self._position = len(self._content) + offset
        else:
            raise ValueError("Invalid whence value")

# Helper function to upload file to S3
async def upload_file_to_s3(file_content: bytes, bucket_name: str, object_name: str, content_type: str) -> Optional[str]:
    """Uploads a file to an S3 bucket."""
    if s3_client is None:
        raise NoCredentialsError("S3 client not initialized.")
    try:
        s3_client.upload_fileobj(
            FileContent(file_content), # Use our custom FileContent helper
            bucket_name,
            object_name,
            ExtraArgs={'ContentType': content_type}
        )
        s3_url = f"https://{bucket_name}.s3.{AWS_REGION}.amazonaws.com/{object_name}"
        return s3_url
    except ClientError as e:
        print(f"S3 Client Error during upload: {e}")
        raise
    except Exception as e:
        print(f"Unexpected error during S3 upload: {e}")
        raise

# Helper function to create a presigned URL
def create_presigned_url(bucket_name: str, object_name: str, expiration: int = 3600):
    """
    Generate a presigned URL to share an S3 object.
    """
    if s3_client is None:
        print("S3 client not initialized, cannot create presigned URL.")
        return None

    try:
        response = s3_client.generate_presigned_url(
            'get_object',
            Params={'Bucket': bucket_name, 'Key': object_name},
            ExpiresIn=expiration
        )
    except ClientError as e:
        print(f"Error generating presigned URL: {e}")
        return None
    except NoCredentialsError:
        print("AWS credentials not found. Cannot generate presigned URL.")
        return None
    except Exception as e:
        print(f"An unexpected error occurred while generating presigned URL: {e}")
        return None
    return response

import json # NEW: Import json for loading data
import os  

router = APIRouter()

# Define static phrase cards data in the backend as the source of truth.
# UPDATED: Structure to include phrases_id and phrases_name
# Function to load PHRASE_CARDS_DATA from a JSON file
def _load_phrase_cards_data():
    # Adjust the path as necessary. This assumes 'config' is a sibling of 'api'
    # or a direct child of the project root if main.py is in the root.
    # For robust pathing, consider using pathlib.Path
    current_dir = os.path.dirname(__file__)
    # Assuming 'config' folder is at the same level as 'api' folder
    file_path = os.path.join(current_dir, "..", "config", "phrase_cards.json")
    
    try:
        with open(file_path, 'r') as f:
            data = json.load(f)
            # Basic validation to ensure it's a list
            if not isinstance(data, list):
                raise ValueError("Phrase cards data is not a list.")
            return data
    except FileNotFoundError:
        print(f"ERROR: phrase_cards.json not found at {file_path}. Please ensure the file exists.")
        return [] # Return empty list or raise an error as appropriate
    except json.JSONDecodeError:
        print(f"ERROR: Invalid JSON in {file_path}. Please check the file format.")
        return []
    except Exception as e:
        print(f"An unexpected error occurred while loading phrase cards data: {e}")
        return []

# Load PHRASE_CARDS_DATA once when the module is imported
PHRASE_CARDS_DATA = _load_phrase_cards_data()

router = APIRouter()

# Pydantic model for the POST request body for generating a presigned URL
class PresignedUrlRequest(BaseModel):
    slp_id: str
    patient_id: str
    recording_uuid: str # This UUID refers to the 's3_file_uuid' now
    phrase_number: int

# Pydantic model for response when getting recording UUID
class RecordingUuidResponse(BaseModel):
    recording_uuid: str
    message: str = "Recording UUID retrieved successfully."

# Pydantic model for the request body for the combined audio playback URL API
class GetAudioPlaybackUrlRequest(BaseModel):
    slp_id: str
    patient_id: str
    set_id: str
    phrase_id: str
class GetRecordingUuidByPhraseRequest(BaseModel):
    slp_id: str
    patient_id: str
    set_id: str
    phrase_id: str
# Pydantic model for the response for the combined audio playback URL API
class AudioPlaybackUrlResponse(BaseModel):
    url: str
    message: str = "Audio playback URL generated successfully."

# Pydantic model for the response when getting phrase set names
class PhraseSetNameResponse(BaseModel):
    id: str
    name: str

# Pydantic model for a single phrase within a set
class PhraseDetail(BaseModel):
    phrases_id: str
    phrases_name: str

# Pydantic model for the request body when getting phrases for a specific set
class GetPhraseSetPhrasesRequest(BaseModel):
    set_id: str

# Pydantic model for the response when getting phrases for a specific set
class PhraseSetPhrasesResponse(BaseModel):
    id: str
    name: str
    phrases: List[PhraseDetail] # List of PhraseDetail objects


@router.post("/audio_upload", response_model=MessageResponse)
async def upload_audio(
    file: UploadFile = File(...),
    slp_id: str = Form(...),
    patient_id: str = Form(...),
    set_id: str = Form(...),
    phrase_id: str = Form(...),
    conn: asyncpg.Connection = Depends(get_db_connection)
):
    """
    Handles audio file uploads to AWS S3 and updates PostgreSQL with recording metadata.
    If a recording for the same patient/phrase already exists, it is overwritten.
    Folder name is slpName_patientName, file name stays as slpid_patientid_audio_uuid_phrasenumber.EXT
    """
    if s3_client is None:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                            detail="AWS S3 client not initialized. Check credentials.")
    if S3_BUCKET is None:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                            detail="S3 bucket name not configured.")
    if AWS_REGION is None:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                            detail="AWS region not configured.")

    # Look up phrase_text and phrase_number from PHRASE_CARDS_DATA
    phrase_text = None
    phrase_number = None
    
    # Handle both numeric and string set IDs
    if set_id.isdigit():
        # Convert numeric ID to string format used in JSON
        json_set_id = f"set{set_id}"
    else:
        json_set_id = set_id
    
    for phrase_set in PHRASE_CARDS_DATA:
        if phrase_set["id"] == json_set_id:
            for i, phrase_detail in enumerate(phrase_set["phrases"]):
                if phrase_detail["phrases_id"] == phrase_id:
                    phrase_text = phrase_detail["phrases_name"]
                    phrase_number = i + 1
                    break
            if phrase_text:
                break

    if not phrase_text or not phrase_number:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND,
                            detail=f"Phrase with set_id '{set_id}' and phrase_id '{phrase_id}' not found in PHRASE_CARDS_DATA.")

    # Get human-readable folder names from DB
    slp_name = await conn.fetchval("SELECT name FROM slps WHERE slp_id = $1", slp_id)
    patient_name = await conn.fetchval(
        "SELECT name FROM patients WHERE patient_id = $1 AND slp_id = $2",
        patient_id, slp_id
    )

    if not slp_name or not patient_name:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND,
                            detail="SLP or patient name not found.")

    # Sanitize names for S3 key
    import re
    safe_slp_name = re.sub(r'[^A-Za-z0-9_-]', '_', slp_name)
    safe_patient_name = re.sub(r'[^A-Za-z0-9_-]', '_', patient_name)
    folder_name = f"{safe_slp_name}_{safe_patient_name}"

    # Check if a recording already exists for this patient and phrase
    existing_recording = await conn.fetchrow(
        "SELECT s3_key, id FROM recordings WHERE slp_id = $1 AND patient_id = $2 AND phrase_text = $3 AND phrase_number = $4",
        slp_id, patient_id, phrase_text, phrase_number
    )

    try:
        async with conn.transaction():
            if existing_recording:
                old_s3_key = existing_recording['s3_key']
                old_recording_db_id = existing_recording['id']

                try:
                    s3_client.delete_object(Bucket=S3_BUCKET, Key=old_s3_key)
                    print(f"Deleted old S3 object: {old_s3_key}")
                except ClientError as e:
                    print(f"Warning: Failed to delete old S3 object {old_s3_key}: {e}")
                except Exception as e:
                    print(f"Warning: Unexpected error during old S3 object deletion {old_s3_key}: {e}")

                await conn.execute(
                    "DELETE FROM recordings WHERE id = $1",
                    old_recording_db_id
                )
                print(f"Deleted old recording metadata from DB for ID: {old_recording_db_id}")

            # Build file name (unchanged) and new folder structure
            file_extension = os.path.splitext(file.filename)[1] if file.filename else ".wav"
            if not file_extension:
                file_extension = ".wav"

            file_uuid = str(uuid.uuid4())
            file_name = f"{slp_id}_{patient_id}_audio_{set_id}_{file_uuid}_phrase{phrase_number}{file_extension}"
            s3_key = f"{folder_name}/recordings/{file_name}"

            file_content = await file.read()
            s3_url = await upload_file_to_s3(file_content, S3_BUCKET, s3_key, file.content_type)

            if not s3_url:
                raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                                    detail="Failed to upload new file to S3.")

            patient_exists = await conn.fetchval(
                "SELECT EXISTS(SELECT 1 FROM patients WHERE patient_id = $1 AND slp_id = $2)",
                patient_id, slp_id
            )
            if not patient_exists:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND,
                                    detail=f"Patient with ID {patient_id} under SLP {slp_id} not found. Cannot store recording metadata.")

            await conn.execute(
                """
                INSERT INTO recordings (slp_id, patient_id, phrase_number, phrase_text, s3_key, s3_url, content_type, s3_file_uuid)
                VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
                """,
                slp_id,
                patient_id,
                phrase_number,
                phrase_text,
                s3_key,
                s3_url,
                file.content_type,
                file_uuid
            )

            # Update patient_phrase_progress table
            await conn.execute(
                """
                INSERT INTO patient_phrase_progress (patient_id, set_id, phrase_id, is_recorded, recorded_at)
                VALUES ($1, $2, $3, TRUE, NOW())
                ON CONFLICT (patient_id, set_id, phrase_id) 
                DO UPDATE SET 
                    is_recorded = TRUE, 
                    recorded_at = NOW()
                """,
                patient_id,
                set_id,
                phrase_id
            )

        return MessageResponse(
            message="Audio uploaded and metadata saved successfully (old recording overwritten if existed)!",
            detail=s3_url,
            success=True
        )
    except NoCredentialsError:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                            detail="AWS credentials not found. Please configure them.")
    except ClientError as e:
        print(f"S3 Client Error: {e}")
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                            detail=f"S3 upload failed: {e}")
    except HTTPException as e:
        raise e
    except Exception as e:
        print(f"Error during audio upload or metadata storage: {e}")
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                            detail=f"Failed to upload audio or save metadata: {e}")

@router.post("/audio_presigned_url", response_model=MessageResponse)
async def get_presigned_audio_url(
    request_body: PresignedUrlRequest, # Use the new Pydantic model for the request body
    conn: asyncpg.Connection = Depends(get_db_connection)
):
    """
    Generates a presigned URL for a specific audio recording.
    The recording metadata is checked from PostgreSQL.
    Accepts slp_id, patient_id, recording_uuid, and phrase_number in the request body.
    """
    slp_id = request_body.slp_id
    patient_id = request_body.patient_id
    recording_uuid = request_body.recording_uuid # This now refers to the s3_file_uuid
    phrase_number = request_body.phrase_number

    if s3_client is None or S3_BUCKET is None or AWS_REGION is None:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                            detail="S3 configuration missing or client not initialized.")

    # Retrieve s3_key from PostgreSQL using recording_uuid (now s3_file_uuid column)
    recording_record = await conn.fetchrow(
        "SELECT s3_key FROM recordings WHERE s3_file_uuid = $1 AND slp_id = $2 AND patient_id = $3 AND phrase_number = $4",
        recording_uuid, slp_id, patient_id, phrase_number
    )

    if not recording_record:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND,
                            detail="Recording metadata not found in database or does not match provided details.")

    object_name = recording_record["s3_key"] # Use the S3 key retrieved from the database

    presigned_url = create_presigned_url(S3_BUCKET, object_name)

    if presigned_url:
        return MessageResponse(message="Presigned URL generated successfully", detail=presigned_url, success=True)
    else:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                            detail="Failed to generate presigned URL.")

# NEW API: Get all phrase set names (for initial display) - MOVED TO audio_api.py
@router.post("/get_phrase_set_names", response_model=List[PhraseSetNameResponse])
async def get_phrase_set_names():
    """
    Retrieves the IDs and names of all available phrase sets.
    """
    return [PhraseSetNameResponse(id=s["id"], name=s["name"]) for s in PHRASE_CARDS_DATA]

# NEW API: Get all phrases for a specific set - MOVED TO audio_api.py
@router.post("/get_phrase_set_phrases", response_model=PhraseSetPhrasesResponse)
async def get_phrase_set_phrases(request_body: GetPhraseSetPhrasesRequest):
    """
    Retrieves the full list of phrases (with IDs and names) for a given phrase set ID.
    """
    set_id = request_body.set_id
    for phrase_set in PHRASE_CARDS_DATA:
        if phrase_set["id"] == set_id:
            # Ensure the phrases are returned in the PhraseDetail format
            phrases_detail = [PhraseDetail(phrases_id=p["phrases_id"], phrases_name=p["phrases_name"]) for p in phrase_set["phrases"]]
            return PhraseSetPhrasesResponse(id=phrase_set["id"], name=phrase_set["name"], phrases=phrases_detail)
    raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Phrase set with ID '{set_id}' not found.")


# NEW API: Get recording UUID by phrase details - MOVED TO audio_api.py
@router.post("/get_recording_uuid_by_phrase", response_model=RecordingUuidResponse)
async def get_recording_uuid_by_phrase(
    request_body: GetRecordingUuidByPhraseRequest,
    conn: asyncpg.Connection = Depends(get_db_connection)
):
    """
    Retrieves the s3_file_uuid (recording_uuid) for a specific recorded phrase.
    Requires slp_id, patient_id, set_id, and phrase_id in the request body.
    """
    slp_id = request_body.slp_id
    patient_id = request_body.patient_id
    set_id = request_body.set_id
    phrase_id = request_body.phrase_id

    # 1. Find the phrase_text and phrase_number from PHRASE_CARDS_DATA
    phrase_text = None
    phrase_number = None
    for phrase_set in PHRASE_CARDS_DATA:
        if phrase_set["id"] == set_id:
            for i, phrase_detail in enumerate(phrase_set["phrases"]):
                if phrase_detail["phrases_id"] == phrase_id:
                    phrase_text = phrase_detail["phrases_name"]
                    phrase_number = i + 1 # Phrase numbers are 1-indexed based on list position
                    break
            if phrase_text:
                break

    if not phrase_text or not phrase_number:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND,
                            detail=f"Phrase with set_id '{set_id}' and phrase_id '{phrase_id}' not found in phrase card data.")

    # 2. Query the database for the s3_file_uuid
    recording_record = await conn.fetchrow(
        "SELECT s3_file_uuid FROM recordings WHERE slp_id = $1 AND patient_id = $2 AND phrase_text = $3 AND phrase_number = $4",
        slp_id, patient_id, phrase_text, phrase_number
    )

    if not recording_record:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND,
                            detail=f"Recording not found for patient '{patient_id}' (SLP '{slp_id}') for phrase '{phrase_text}' (phrase_number {phrase_number}).")

    # FIX: Convert UUID object to string before returning
    return RecordingUuidResponse(recording_uuid=str(recording_record['s3_file_uuid']))

# NEW API: Get audio playback URL directly by phrase details - MOVED TO audio_api.py
@router.post("/get_audio_playback_url", response_model=AudioPlaybackUrlResponse)
async def get_audio_playback_url(
    request_body: GetAudioPlaybackUrlRequest,
    conn: asyncpg.Connection = Depends(get_db_connection)
):
    """
    Generates a presigned URL for a specific audio recording for playback.
    Accepts slp_id, patient_id, set_id, and phrase_id in the request body.
    """
    slp_id = request_body.slp_id
    patient_id = request_body.patient_id
    set_id = request_body.set_id
    phrase_id = request_body.phrase_id

    # 1. Find the phrase_text and phrase_number from PHRASE_CARDS_DATA
    phrase_text = None
    phrase_number = None
    
    # Handle both numeric and string set IDs
    if set_id.isdigit():
        # Convert numeric ID to string format used in JSON
        json_set_id = f"set{set_id}"
    else:
        json_set_id = set_id
    
    for phrase_set in PHRASE_CARDS_DATA:
        if phrase_set["id"] == json_set_id:
            for i, phrase_detail in enumerate(phrase_set["phrases"]):
                if phrase_detail["phrases_id"] == phrase_id:
                    phrase_text = phrase_detail["phrases_name"]
                    phrase_number = i + 1 # Phrase numbers are 1-indexed based on list position
                    break
            if phrase_text:
                break

    if not phrase_text or not phrase_number:
        raise HTTPException(status_code = status.HTTP_200_OK,
                            detail=f"Phrase with set_id '{set_id}' and phrase_id '{phrase_id}' not found in phrase card data.")

    # 2. Query the database for the s3_file_uuid and s3_key
    recording_record = await conn.fetchrow(
        "SELECT s3_file_uuid, s3_key, phrase_number FROM recordings WHERE slp_id = $1 AND patient_id = $2 AND phrase_text = $3 AND phrase_number = $4",
        slp_id, patient_id, phrase_text, phrase_number
    )

    if not recording_record:
        raise HTTPException(status_code = status.HTTP_200_OK
,
                            detail=f"Recording not found for patient '{patient_id}' (SLP '{slp_id}') for phrase '{phrase_text}' (phrase_number {phrase_number}).")

    object_name = recording_record["s3_key"]

    # 3. Generate presigned URL using the create_presigned_url function within this same file
    if s3_client is None or S3_BUCKET is None or AWS_REGION is None:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                            detail="S3 configuration missing or client not initialized in backend.")

    presigned_url = create_presigned_url(S3_BUCKET, object_name)

    if not presigned_url:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                            detail="Failed to generate presigned URL for playback.")

    return AudioPlaybackUrlResponse(url=presigned_url)

