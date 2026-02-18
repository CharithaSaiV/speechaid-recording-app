# api/slp_api.py
from fastapi import APIRouter, Depends, HTTPException, status
import datetime
from pydantic import BaseModel
from typing import List, Dict, Any, Optional
import uuid
import asyncpg
import httpx
# S3 related imports
import boto3
from botocore.exceptions import NoCredentialsError, ClientError
from dotenv import load_dotenv # Import load_dotenv
from models import SLPSignupRequest, PatientRegistrationRequest, MessageResponse, PatientGetProgressRequest, PatientGetProgressResponse, PatientSetProgress
from services.database import get_db_connection
import uuid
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

# Pydantic model for a single phrase set's progress
class PhraseSetProgress(BaseModel):
    set_id: str
    set_name: str
    total_phrases: int
    completed_phrases: int
    is_complete: bool

# Pydantic model for the overall patient progress report
class PatientProgressReport(BaseModel):
    patient_id: str
    patient_name: str
    slp_id: str
    sets_progress: List[PhraseSetProgress]
    total_progress: float # Correct field name

# Pydantic model for the POST request body for patient progress
class PatientProgressRequest(BaseModel):
    slp_id: str
    patient_id: str

# MODIFIED: Pydantic model for the POST request body for getting patients by SLP ID
# Now includes an optional search
class SLPGetPatientsRequest(BaseModel):
    slp_id: str
    search: Optional[str] = None # NEW: Optional search query field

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


# MODIFIED: PatientRegistrationRequest with phone_number
class PatientRegistrationRequest(BaseModel):
    slp_id: str
    name: str
    age: int
    ailment: str
    severity: str
    gender: str
    clinic_name: str
    phone_number: Optional[str] = None # NEW: Optional phone number field

# NEW: Pydantic model for updating patient details
class PatientUpdateRequest(BaseModel):
    slp_id: str
    patient_id: str
    name: Optional[str] = None
    age: Optional[int] = None
    ailment: Optional[str] = None
    severity: Optional[str] = None
    gender: Optional[str] = None
    clinic_name: Optional[str] = None
    phone_number: Optional[str] = None # NEW: Optional phone number field for update

# NEW: Pydantic model for deleting a patient
class PatientDeleteRequest(BaseModel):
    slp_id: str
    patient_id: str
# NEW: Pydantic model for the response when getting a list of patients, including message and success
class SLPGetPatientsResponse(BaseModel):
    patients: List[Dict[str, Any]]
    message: str
    success: bool

class CompletionEmailRequest(BaseModel):
    slp_id: str        # Public SLP ID (e.g., "slp_001")
    patient_id: str    # Public Patient ID (e.g., "pat_123")
    set_id: str = None # Optional set_id for set-specific completion

class CompletionEmailResponse(BaseModel):
    success: bool
    detail: str


# REMOVED: PatientSearchRequest and SearchedPatient models as they are no longer needed.

load_dotenv()

# S3 Configuration (MOVED BACK HERE)
AWS_ACCESS_KEY_ID = os.getenv('AWS_ACCESS_KEY_ID')
AWS_SECRET_ACCESS_KEY = os.getenv('AWS_SECRET_ACCESS_KEY')
AWS_REGION = os.getenv('AWS_REGION')
S3_BUCKET = os.getenv('S3_BUCKET')

s3_client = None
if AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY and AWS_REGION and S3_BUCKET:
    try:
        s3_client = boto3.client(
            's3',
            region_name=AWS_REGION,
            aws_access_key_id=AWS_ACCESS_KEY_ID,
            aws_secret_access_key=AWS_SECRET_ACCESS_KEY
        )
        print(f"S3 client initialized successfully within slp_api for bucket: {S3_BUCKET}")
    except Exception as e:
        print(f"Error initializing S3 client within audio_api: {e}")
else:
    print("AWS S3 credentials or bucket name not fully set in slp_api. S3 upload/download functionality will be disabled.")

@router.post("/signup", response_model=MessageResponse)
async def signup(slp_details: SLPSignupRequest, conn: asyncpg.Connection = Depends(get_db_connection)):
    """
    Registers a new Speech-Language Pathologist (SLP) in PostgreSQL.
    If an SLP with the given email already exists, it's treated as a login.
    Otherwise, a new SLP is registered.
    """
    try:
        # 1. Try to find SLP by email (primary check for "login")
        existing_slp_by_email = await conn.fetchrow(
            "SELECT slp_id FROM slps WHERE email = $1",
            slp_details.email
        )
        if existing_slp_by_email:
            # SLP found by email, treat as login
            return MessageResponse(
                message="SLP logged in successfully!",
                detail=f"SLP ID: {existing_slp_by_email['slp_id']}", # Return the existing SLP ID from DB
                success=True
            )

        # 2. If no SLP found by email, check if SLP_ID is already taken (conflict for new registration)
        # This prevents a new email from being registered with an SLP_ID that's already in use
        # by a different email.
        existing_slp_by_id = await conn.fetchrow(
            "SELECT slp_id FROM slps WHERE slp_id = $1",
            slp_details.slp_id
        )
        if existing_slp_by_id:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"SLP ID '{slp_details.slp_id}' is already registered with a different email.",
                headers={"X-Error-Reason": "Duplicate SLP ID"}
            )

        # 3. If neither email nor SLP_ID exists, this is a truly new registration
        await conn.execute(
            "INSERT INTO slps (slp_id, name, email) VALUES ($1, $2, $3)",
            slp_details.slp_id, slp_details.name, slp_details.email
        )
        return MessageResponse(
            message="SLP registered successfully!",
            detail=f"SLP ID: {slp_details.slp_id}",
            success=True
        )
    except HTTPException as e:
        # Re-raise HTTPExceptions, they will be caught by the global exception handler
        raise e
    except Exception as e:
        print(f"Error during SLP signup/login: {e}")
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=f"Failed to process SLP request: {e}")

@router.post("/register_patient", response_model=MessageResponse)
async def register_patient(patient_details: PatientRegistrationRequest, conn: asyncpg.Connection = Depends(get_db_connection)):
    """
    Registers a new patient under a specific SLP in PostgreSQL.
    Checks for uniqueness across all provided patient details (name, age, ailment, severity, gender, clinic_name, phone_number)
    under the given SLP. If an exact match is found, it returns a message indicating the patient is already registered.
    Otherwise, a new patient is registered.
    """
    try:
        # Ensure the SLP exists
        slp_exists = await conn.fetchval(
            "SELECT EXISTS(SELECT 1 FROM slps WHERE slp_id = $1)",
            patient_details.slp_id
        )
        if not slp_exists:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND,
                                detail=f"SLP with ID {patient_details.slp_id} not found. Please register the SLP first.",
                                headers={"X-Error-Reason": "SLP Not Found"})

        # MODIFIED: Check if patient with ALL details already exists under this SLP
        existing_patient = await conn.fetchrow(
            """
            SELECT patient_id FROM patients
            WHERE slp_id = $1
            AND name = $2
            AND age = $3
            AND ailment = $4
            AND severity = $5
            AND gender = $6
            AND clinic_name = $7
            AND (phone_number = $8 OR (phone_number IS NULL AND $8 IS NULL))
            """,
            patient_details.slp_id,
            patient_details.name,
            patient_details.age,
            patient_details.ailment,
            patient_details.severity,
            patient_details.gender,
            patient_details.clinic_name,
            patient_details.phone_number # Pass phone_number for comparison
        )

        if existing_patient:
            # Patient with exact same details already exists under this SLP
            return MessageResponse(
                message="Patient with these exact details is already registered under this SLP.",
                detail=f"Existing Patient ID: {existing_patient['patient_id']}",
                success=True
            )

        # If not found, generate a unique patient_id and insert new patient
        generated_patient_id = str(uuid.uuid4())

        await conn.execute(
            """
            INSERT INTO patients (patient_id, name, age, ailment, severity, gender, clinic_name, slp_id, phone_number)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
            """,
            generated_patient_id,
            patient_details.name,
            patient_details.age,
            patient_details.ailment,
            patient_details.severity,
            patient_details.gender,
            patient_details.clinic_name,
            patient_details.slp_id,
            patient_details.phone_number
        )

        return MessageResponse(message="Patient registered successfully!", detail=f"Patient ID: {generated_patient_id}", success=True)
    except HTTPException as e:
        raise e
    except Exception as e:
        print(f"Error during patient registration: {e}")
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=f"Failed to register patient: {e}")

@router.post("/edit_patient", response_model=MessageResponse)
async def edit_patient(patient_update_details: PatientUpdateRequest, conn: asyncpg.Connection = Depends(get_db_connection)):
    """
    Edits the details of an existing patient under a specific SLP in PostgreSQL.
    Only updates fields that are provided in the request body.
    """
    slp_id = patient_update_details.slp_id
    patient_id = patient_update_details.patient_id

    try:
        # Verify SLP and Patient existence and ownership
        patient_exists = await conn.fetchval(
            "SELECT EXISTS(SELECT 1 FROM patients WHERE patient_id = $1 AND slp_id = $2)",
            patient_id, slp_id
        )
        if not patient_exists:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND,
                                detail=f"Patient with ID {patient_id} not found under SLP {slp_id}.")

        # Build dynamic UPDATE query
        update_fields = []
        update_values = []
        param_counter = 1

        # Collect fields to update, excluding slp_id and patient_id
        update_data = patient_update_details.dict(exclude_unset=True) # Only include fields that were explicitly set
        
        # Remove slp_id and patient_id as they are used in WHERE clause
        update_data.pop("slp_id", None)
        update_data.pop("patient_id", None)

        if not update_data:
            return MessageResponse(message="No fields provided for update.", success=True)

        for field, value in update_data.items():
            update_fields.append(f"{field} = ${param_counter}")
            update_values.append(value)
            param_counter += 1
        
        # Always update last_edited_at to NOW() when editing
        update_fields.append(f"last_edited_at = NOW()")

        # Add patient_id and slp_id to the end of values for the WHERE clause
        update_values.append(patient_id)
        update_values.append(slp_id)

        query = f"UPDATE patients SET {', '.join(update_fields)} WHERE patient_id = ${param_counter} AND slp_id = ${param_counter + 1}"
        
        status_code = await conn.execute(query, *update_values)
        
        if "UPDATE 0" in status_code:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND,
                                detail=f"Patient with ID {patient_id} under SLP {slp_id} not found or no changes were made.")


        return MessageResponse(message="Patient details updated successfully!", success=True)
    except HTTPException as e:
        raise e
    except Exception as e:
        print(f"Error during patient update: {e}")
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=f"Failed to update patient: {e}")


@router.post("/delete_patient", response_model=MessageResponse)
async def delete_patient(patient_delete_details: PatientDeleteRequest, conn: asyncpg.Connection = Depends(get_db_connection)):
    """
    Deletes a patient from PostgreSQL. Associated recordings are NOT deleted.
    Requires slp_id and patient_id in the request body.
    """
    slp_id = patient_delete_details.slp_id
    patient_id = patient_delete_details.patient_id

    try:
        # Verify SLP and Patient existence and ownership before deleting
        patient_exists = await conn.fetchval(
            "SELECT EXISTS(SELECT 1 FROM patients WHERE patient_id = $1 AND slp_id = $2)",
            patient_id, slp_id
        )
        if not patient_exists:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND,
                                detail=f"Patient with ID {patient_id} not found under SLP {slp_id}.")

        # Only delete the patient record. Recordings are kept.
        status_code = await conn.execute(
            "DELETE FROM patients WHERE patient_id = $1 AND slp_id = $2",
            patient_id, slp_id
        )
        
        if "DELETE 0" in status_code:
            # This implies the patient wasn't found even after the initial check,
            # which could happen in a race condition, or if the initial check was flawed.
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND,
                                detail=f"Patient with ID {patient_id} under SLP {slp_id} not found for deletion.")

        return MessageResponse(message="Patient deleted successfully! Recordings remain.", success=True)
    except HTTPException as e:
        raise e
    except Exception as e:
        print(f"Error during patient deletion: {e}")
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=f"Failed to delete patient: {e}")


@router.post("/get_patients", response_model=SLPGetPatientsResponse) # MODIFIED: Response model
async def get_patients_for_slp(request_body: SLPGetPatientsRequest, conn: asyncpg.Connection = Depends(get_db_connection)):
    """
    Retrieves all patients registered under a given SLP from PostgreSQL,
    optionally filtered by name, and including their overall progress percentage.
    Accepts slp_id and an optional search in the request body.
    """
    slp_id = request_body.slp_id
    search = request_body.search # Corrected variable name to match Pydantic model

    try:
        # Start with the base query for the SLP
        query_parts = ["SELECT id, patient_id, name, age, ailment, severity, gender, clinic_name, slp_id, phone_number, registered_at, last_edited_at FROM patients WHERE slp_id = $1"]
        params = [slp_id]
        param_counter = 2 # Start counter for additional parameters

        if search:
            query_parts.append(f" AND name ILIKE ${param_counter}")
            params.append(f"%{search}%")
            param_counter += 1
        
        # Add ORDER BY clause at the very end
        query_parts.append(" ORDER BY last_edited_at DESC")
        
        query = "".join(query_parts) # Join all parts to form the final query

        patients_records = await conn.fetch(query, *params)
        patients_list = []
        for patient_record in patients_records:
            patient_data = dict(patient_record) # Convert Row to dict

            # Calculate progress for this patient (logic adapted from get_patient_progress)
            recorded_phrases_data = await conn.fetch(
                "SELECT phrase_text, phrase_number FROM recordings WHERE slp_id = $1 AND patient_id = $2",
                slp_id, patient_data['patient_id']
            )
            recorded_phrases_set = {(r['phrase_text'], r['phrase_number']) for r in recorded_phrases_data}

            total_recorded_phrases_overall = 0
            total_possible_phrases_overall = 0

            for phrase_set in PHRASE_CARDS_DATA:
                total_phrases_in_set = len(phrase_set["phrases"])
                completed_phrases_in_set = 0
                # Note: PHRASE_CARDS_DATA phrases now have 'phrases_name' not just string
                for i, phrase_detail in enumerate(phrase_set["phrases"]):
                    phrase_text = phrase_detail["phrases_name"]
                    phrase_number = i + 1 # Phrase numbers are 1-indexed based on list position
                    if (phrase_text, phrase_number) in recorded_phrases_set:
                        completed_phrases_in_set += 1
                total_recorded_phrases_overall += completed_phrases_in_set
                total_possible_phrases_overall += total_phrases_in_set
            
            total_progress = 0.0
            if total_possible_phrases_overall > 0:
                total_progress = (total_recorded_phrases_overall / total_possible_phrases_overall) * 100
            
            patient_data['total_progress'] = round(total_progress, 2)
            patients_list.append(patient_data)
        
        # NEW: Conditional message based on search results
        if not patients_list and search:
            return SLPGetPatientsResponse(
                patients=[],
                message="No patient found with that details.",
                success=True # Still a successful operation, just no matches
            )
        elif not patients_list:
            return SLPGetPatientsResponse(
                patients=[],
                message="No patients registered yet.",
                success=True
            )
        else:
            return SLPGetPatientsResponse(
                patients=patients_list,
                message="Patients retrieved successfully.",
                success=True
            )

    except Exception as e:
        print(f"Error fetching patients for SLP {slp_id}: {e}")
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=f"Failed to retrieve patients: {e}")



# MODIFIED: Changed from GET to POST and moved parameters to request body
# @router.post("/get_patient_progress", response_model=PatientProgressReport)
# async def get_patient_progress(request_body: PatientProgressRequest, conn: asyncpg.Connection = Depends(get_db_connection)):
#     """
#     Tracks and returns the progress of a specific patient across all phrase sets.
#     Reports which sets are completed and how many phrases within each set are finished.
#     Accepts slp_id and patient_id in the request body.
#     """
#     slp_id = request_body.slp_id
#     patient_id = request_body.patient_id

#     try:
#         # 1. Verify SLP and Patient existence
#         patient_record = await conn.fetchrow(
#             "SELECT name FROM patients WHERE slp_id = $1 AND patient_id = $2",
#             slp_id, patient_id
#         )
#         if not patient_record:
#             raise HTTPException(status_code=status.HTTP_404_NOT_FOUND,
#                                 detail=f"Patient with ID {patient_id} not found under SLP {slp_id}.")

#         patient_name = patient_record['name']

#         # 2. Fetch all recordings for this patient
#         recorded_phrases_data = await conn.fetch(
#             "SELECT phrase_text, phrase_number FROM recordings WHERE slp_id = $1 AND patient_id = $2",
#             slp_id, patient_id
#         )

#         # Create a set of recorded phrases for quick lookup: (phrase_text, phrase_number)
#         recorded_phrases_set = {(r['phrase_text'], r['phrase_number']) for r in recorded_phrases_data}

#         sets_progress: List[PhraseSetProgress] = []
#         total_recorded_phrases_overall = 0
#         total_possible_phrases_overall = 0

#         # 3. Iterate through predefined phrase sets and calculate progress
#         for phrase_set in PHRASE_CARDS_DATA:
#             set_id = phrase_set["id"]
#             set_name = phrase_set["name"]
#             total_phrases_in_set = len(phrase_set["phrases"])
#             completed_phrases_in_set = 0

#             # Note: PHRASE_CARDS_DATA phrases now have 'phrases_name' not just string
#             for i, phrase_detail in enumerate(phrase_set["phrases"]):
#                 phrase_text = phrase_detail["phrases_name"]
#                 phrase_number = i + 1 # Phrase numbers are 1-indexed based on list position
# NEW API: Get all phrases for a specific set
@router.post("/get_phrases", response_model=PhraseSetPhrasesResponse)
async def get_phrases(request_body: GetPhraseSetPhrasesRequest):
    """
    Retrieves the full list of phrases (with IDs and names) for a given phrase set ID.
    Handles both numeric (e.g., "1") and string (e.g., "set1") set IDs.
    """
    set_id = request_body.set_id
    
    # Handle both numeric and string set IDs
    if set_id.isdigit():
        # Convert numeric ID to string format used in JSON
        json_set_id = f"set{set_id}"
    else:
        json_set_id = set_id
    
    for phrase_set in PHRASE_CARDS_DATA:
        if phrase_set["id"] == json_set_id:
            # Ensure the phrases are returned in the PhraseDetail format
            phrases_detail = [PhraseDetail(phrases_id=p["phrases_id"], phrases_name=p["phrases_name"]) for p in phrase_set["phrases"]]
            return PhraseSetPhrasesResponse(id=phrase_set["id"], name=phrase_set["name"], phrases=phrases_detail)
    
    raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Phrase set with ID '{set_id}' not found.")


@router.post("/send_set_completion_email", response_model=CompletionEmailResponse)
@router.post("/send_completion_email", response_model=CompletionEmailResponse)
async def send_completion_email(
    request_body: CompletionEmailRequest,
    conn: asyncpg.Connection = Depends(get_db_connection)
):
    import smtplib
    from email.mime.text import MIMEText
    from email.mime.multipart import MIMEMultipart

    slp_id = request_body.slp_id
    patient_id = request_body.patient_id
    set_id = request_body.set_id

    try:
        # Fetch SLP info
        slp_record = await conn.fetchrow(
            "SELECT slp_id, name FROM slps WHERE slp_id = $1", slp_id
        )
        if not slp_record:
            raise HTTPException(status_code=404, detail=f"SLP with ID '{slp_id}' not found.")

        # Fetch Patient info
        patient_record = await conn.fetchrow(
            """
            SELECT patient_id, name, completion_email_sent
            FROM patients
            WHERE patient_id = $1 AND slp_id = $2
            """,
            patient_id, slp_id
        )
        if not patient_record:
            raise HTTPException(status_code=404, detail=f"Patient with ID '{patient_id}' not found under SLP '{slp_id}'.")

        # If set_id is provided, check if that specific set is completed
        if set_id:
            # Handle both numeric and string set IDs
            if set_id.isdigit():
                json_set_id = f"set{set_id}"
            else:
                json_set_id = set_id
            
            # Find the phrase set
            phrase_set = None
            for ps in PHRASE_CARDS_DATA:
                if ps["id"] == json_set_id:
                    phrase_set = ps
                    break
            
            if not phrase_set:
                raise HTTPException(status_code=404, detail=f"Phrase set with ID '{set_id}' not found.")
            
            # Check progress for this specific set
            progress_rows = await conn.fetch(
                """
                SELECT phrase_id
                FROM patient_phrase_progress
                WHERE patient_id = $1 AND set_id = $2 AND is_recorded = TRUE
                """,
                patient_id, set_id
            )
            
            completed_phrase_ids = {str(row["phrase_id"]) for row in progress_rows}
            valid_phrase_ids = {str(p["phrases_id"]) for p in phrase_set["phrases"]}
            actual_completed = [pid for pid in completed_phrase_ids if pid in valid_phrase_ids]
            
            total_phrases = len(phrase_set["phrases"])
            completed_count = len(actual_completed)
            
            if completed_count != total_phrases:
                return CompletionEmailResponse(
                    success=False,
                    detail=f"Set {set_id} is not completed yet. {completed_count}/{total_phrases} phrases recorded."
                )
            
            # Check if set completion has already been logged (only after validating completion)
            existing_completion = await conn.fetchrow(
                """
                SELECT submitted_at FROM set_completion_log 
                WHERE slp_id = $1 AND patient_id = $2 AND set_id = $3
                """,
                slp_id, patient_id, set_id
            )
            
            if existing_completion:
                return CompletionEmailResponse(
                    success=False,
                    detail=f"Completion email for set {set_id} has already been sent."
                )
            
            # Log the set completion
            await conn.execute(
                """
                INSERT INTO set_completion_log (slp_id, patient_id, set_id, submitted_at)
                VALUES ($1, $2, $3, NOW())
                """,
                slp_id, patient_id, set_id
            )
        
        # If no set_id provided, check if all sets are completed
        else:
            # Get overall progress
            progress_rows = await conn.fetch(
                """
                SELECT set_id, phrase_id
                FROM patient_phrase_progress
                WHERE patient_id = $1 AND is_recorded = TRUE
                """,
                patient_id
            )
            
            progress_map = {}
            for row in progress_rows:
                set_key = str(row["set_id"])
                phrase_key = str(row["phrase_id"])
                progress_map.setdefault(set_key, []).append(phrase_key)
            
            # Check all sets are completed
            all_sets_completed = True
            for phrase_set in PHRASE_CARDS_DATA:
                json_set_id = str(phrase_set["id"])
                db_set_id = json_set_id.replace("set", "") if json_set_id.startswith("set") else json_set_id
                
                completed_phrase_ids = progress_map.get(db_set_id, [])
                valid_phrase_ids = {str(p["phrases_id"]) for p in phrase_set["phrases"]}
                actual_completed = [pid for pid in completed_phrase_ids if pid in valid_phrase_ids]
                
                if len(actual_completed) != len(phrase_set["phrases"]):
                    all_sets_completed = False
                    break
            
            if not all_sets_completed:
                return CompletionEmailResponse(
                    success=False,
                    detail="Not all phrase sets are completed yet. Please complete all recordings before sending completion email."
                )

        # If already sent (for overall completion), return a different message
        if not set_id and patient_record["completion_email_sent"]:
            return CompletionEmailResponse(
                success=False,
                detail="Completion email has already been sent for this patient."
            )

        # Compose the message
        if set_id:
            subject = f"Phrase Set {set_id} Recording Completed"
            message = (
                f"Patient {patient_record['name']} (ID: {patient_record['patient_id']}) "
                f"registered under SLP {slp_record['name']} (ID: {slp_record['slp_id']}) "
                f"has completed all recordings for Set {set_id}.\n\n"
                "You may now proceed with the next steps in the process."
            )
        else:
            subject = "Phrase Card Recording Completed"
            message = (
                f"Patient {patient_record['name']} (ID: {patient_record['patient_id']}) "
                f"registered under SLP {slp_record['name']} (ID: {slp_record['slp_id']}) "
                f"has completed all phrase card recordings.\n\n"
                "You may now proceed with the next steps in the process."
            )

        SMTP_SERVER = "smtp.gmail.com"
        SMTP_PORT = 587
        EMAIL_SENDER = "speechaid.infobellit@gmail.com"
        EMAIL_PASSWORD = "nsprvhbboadbnlsh"
        RECIPIENTS = ["vadlasaicharitha@gmail.com", "arunvhuddar@gmail.com", "bhaswatisarma010@gmail.com"]

        msg = MIMEMultipart()
        msg["From"] = EMAIL_SENDER
        msg["To"] = ", ".join(RECIPIENTS)
        msg["Subject"] = subject
        msg.attach(MIMEText(message, "plain"))

        with smtplib.SMTP(SMTP_SERVER, SMTP_PORT) as server:
            server.starttls()
            server.login(EMAIL_SENDER, EMAIL_PASSWORD)
            server.sendmail(EMAIL_SENDER, RECIPIENTS, msg.as_string())

        # Mark as sent in DB (only for overall completion, not set-specific)
        if not set_id:
            await conn.execute(
                "UPDATE patients SET completion_email_sent = TRUE WHERE patient_id = $1",
                patient_id
            )
            detail_message = "Completion email sent successfully to internal reviewers."
        else:
            detail_message = f"Set {set_id} completion email sent successfully to internal reviewers."

        return CompletionEmailResponse(
            success=True,
            detail=detail_message
        )

    except HTTPException:
        raise
    except Exception as e:
        print(f"Error sending completion email: {e}")
        raise HTTPException(
            status_code=500,
            detail=f"Failed to send completion email: {str(e)}"
        )


@router.post("/get_patient_progress", response_model=PatientGetProgressResponse)
async def get_patient_progress(
    request: PatientGetProgressRequest,
    conn: asyncpg.Connection = Depends(get_db_connection)
):
    """
    Enhanced patient progress API that matches the mobile app requirements.
    Returns detailed progress information including completed phrase IDs and submission status.
    """
    patient_id = request.patient_id
    
    try:
        # 1️⃣ Get patient information
        patient_record = await conn.fetchrow(
            """
            SELECT patient_id, name, slp_id 
            FROM patients 
            WHERE patient_id = $1
            """,
            patient_id
        )
        
        if not patient_record:
            raise HTTPException(
                status_code=404, 
                detail=f"Patient not found for ID: {patient_id}"
            )
        
        patient_name = patient_record["name"]
        slp_id = patient_record["slp_id"]
        
        # 2️⃣ Get SLP information
        slp_record = await conn.fetchrow(
            "SELECT * FROM slps WHERE slp_id = $1", 
            slp_id
        )
        
        if not slp_record:
            raise HTTPException(
                status_code=404, 
                detail=f"SLP not found for patient[{patient_id}]"
            )

        # 3️⃣ Fetch ALL recorded phrase progress
        progress_rows = await conn.fetch(
            """
            SELECT set_id, phrase_id
            FROM patient_phrase_progress
            WHERE patient_id = $1 AND is_recorded = TRUE
            """,
            patient_id
        )

        # Build in-memory lookup map: { set_id: [phrase_id, phrase_id...] }
        progress_map = {}
        for row in progress_rows:
            set_key = str(row["set_id"])
            phrase_key = str(row["phrase_id"])
            progress_map.setdefault(set_key, []).append(phrase_key)

        # 4️⃣ Fetch submitted sets
        submitted_rows = await conn.fetch(
            """
            SELECT set_id
            FROM set_completion_log
            WHERE slp_id = $1 AND patient_id = $2
            """,
            slp_id,
            patient_id
        )
        submitted_sets = {str(row["set_id"]) for row in submitted_rows}

        # 5️⃣ Compute progress for each set
        sets_progress = []
        grand_total_phrases = 0
        grand_completed_phrases = 0

        for phrase_set in PHRASE_CARDS_DATA:
            # Handle both numeric and string set IDs (e.g., "1" matches "set1")
            json_set_id = str(phrase_set["id"])
            db_set_id = json_set_id.replace("set", "") if json_set_id.startswith("set") else json_set_id
            
            # Use numeric set_id for response to match your format
            response_set_id = db_set_id
            
            set_name = f"Session {response_set_id}"  # Generate session name to match your format
            phrases_in_set = phrase_set["phrases"]
            total_phrases = len(phrases_in_set)
            grand_total_phrases += total_phrases

            # Get completed phrase IDs for this set
            completed_phrase_ids = progress_map.get(db_set_id, [])
            
            # Only count completed phrases that actually exist in the phrase set
            valid_phrase_ids = {str(p["phrases_id"]) for p in phrases_in_set}
            actual_completed_phrase_ids = [pid for pid in completed_phrase_ids if pid in valid_phrase_ids]
            completed_phrases_count = len(actual_completed_phrase_ids)
            grand_completed_phrases += completed_phrases_count
            
            is_complete = completed_phrases_count == total_phrases
            is_submitted = db_set_id in submitted_sets
            
            sets_progress.append(
                PatientSetProgress(
                    set_id=response_set_id,  # Return numeric set_id to match your format
                    set_name=set_name,
                    total_phrases=total_phrases,
                    completed_phrases=completed_phrases_count,
                    completed_phrase_ids=actual_completed_phrase_ids,
                    is_complete=is_complete,
                    is_submitted=is_submitted
                )
            )

        # 6️⃣ Calculate total progress
        total_progress = 0.0
        if grand_total_phrases > 0:
            total_progress = (grand_completed_phrases / grand_total_phrases) * 100

        return PatientGetProgressResponse(
            patient_id=patient_id,
            patient_name=patient_name,
            slp_id=slp_id,
            total_progress=round(total_progress, 2),
            sets_progress=sets_progress
        )

    except HTTPException:
        raise
    except Exception as e:
        print(f"Error in get_patient_progress: {e}")
        raise HTTPException(
            status_code=500, 
            detail=f"Error getting patient progress: {str(e)}"
        )
