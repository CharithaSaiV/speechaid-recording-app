# SpeechAid Recording Application

A modern audio recording application designed for speech therapy and language assessment with enhanced UI/UX and comprehensive backend integration.

## 🎯 Overview

SpeechAid is a full-stack web application that provides an intuitive interface for recording, managing, and analyzing speech sessions. It features a modern React frontend with Material-UI components and a robust FastAPI backend with PostgreSQL database and AWS S3 integration.

## 🏗️ Architecture

```
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   React Frontend │    │   FastAPI Backend│    │   PostgreSQL DB  │
│                 │◄──►│                 │◄──►│                 │
│ • Recording UI  │    │ • Audio APIs    │    │ • Patient Data  │
│ • Progress Track│    │ • SLP Management│    │ • Session Data  │
│ • Modern Design │    │ • S3 Integration│    │ • Progress Data │
└─────────────────┘    └─────────────────┘    └─────────────────┘
                                │
                                ▼
                       ┌─────────────────┐
                       │   AWS S3 Bucket │
                       │                 │
                       │ • Audio Storage │
                       │ • File Management│
                       └─────────────────┘
```

## 🚀 Features

### Frontend (React + Material-UI)
- **Enhanced Recording Interface**: Modern glassmorphism design with gradient backgrounds
- **Recording Controls**: Start, pause, resume, and stop recording functionality
- **Real-time Timer**: Shows recording duration in MM:SS format
- **Progress Tracking**: Visual progress bars and completion status
- **Status Alerts**: Color-coded alerts for recording states
- **Audio Playback**: Built-in audio player for recorded clips
- **Responsive Design**: Mobile-friendly interface
- **Patient Management**: View and manage patient profiles
- **Session Progress**: Track completion of phrase sets

### Backend (FastAPI + PostgreSQL)
- **Audio Management**: Upload, store, and retrieve audio files
- **Patient Profiles**: Comprehensive patient data management
- **SLP Dashboard**: Speech Language Pathologist management tools
- **Progress Tracking**: Monitor patient progress over time
- **Phrase Management**: Configurable phrase sets for sessions
- **Email Notifications**: Automated completion emails
- **AWS S3 Integration**: Scalable audio storage
- **RESTful APIs**: Clean and documented API endpoints

## 📋 Application Flow

### 1. User Authentication & Setup
```
Login → SLP Dashboard → Select Patient → Choose Session Set
```

### 2. Recording Session
```
Load Phrase → Display Text → Start Recording → 
Pause/Resume (Optional) → Stop Recording → Save Audio
```

### 3. Progress Management
```
Upload to S3 → Update Database → Mark Complete → 
Track Progress → Send Notifications → Next Phrase
```

### 4. Session Completion
```
All Phrases Complete → Generate Report → 
Send Email → Update Dashboard → Start New Session
```

## 🛠️ Technology Stack

### Frontend
- **React 18** - Modern UI framework
- **Material-UI (MUI)** - Component library
- **Vite** - Build tool and dev server
- **Lucide React** - Icon library
- **React Router** - Navigation

### Backend
- **FastAPI** - Modern Python web framework
- **PostgreSQL** - Primary database
- **asyncpg** - Async PostgreSQL driver
- **AWS S3** - Audio file storage
- **Boto3** - AWS SDK for Python
- **Pydantic** - Data validation

### Infrastructure
- **Nginx** - Reverse proxy and static file serving
- **Docker** - Containerization (optional)
- **GitHub** - Version control and CI/CD

## 📁 Project Structure

```
speechaid-recording-app/
├── Record_Audio_FE/                 # React Frontend
│   ├── src/
│   │   ├── pages/
│   │   │   ├── RecordingView.jsx    # Main recording interface
│   │   │   ├── DashBoard.jsx        # SLP dashboard
│   │   │   ├── Login.jsx            # Authentication
│   │   │   └── HomeView.jsx         # Patient selection
│   │   ├── components/
│   │   │   ├── Header.jsx           # Navigation header
│   │   │   ├── PatientCard.jsx      # Patient display
│   │   │   └── AddPatientDialog.jsx # Patient creation
│   │   ├── hooks/
│   │   │   └── usefetch.jsx         # Custom API hook
│   │   └── assets/                  # Images and resources
│   ├── package.json
│   └── vite.config.js
├── Record_BE/                       # FastAPI Backend
│   ├── main.py                      # FastAPI application entry
│   ├── models.py                    # Database models
│   ├── api/                         # API endpoints
│   │   ├── audio_api.py             # Audio recording/upload
│   │   ├── slp_api.py               # SLP management
│   │   └── llm_api.py               # LLM integration
│   ├── services/                    # Core services
│   │   ├── database.py              # PostgreSQL connection
│   │   └── s3_services.py           # AWS S3 integration
│   ├── config/                      # Configuration files
│   │   └── phrase_cards.json       # Phrase sets data
│   ├── requirements.txt             # Python dependencies
│   └── nginx.conf                   # Nginx configuration
└── README.md                        # This file
```

## 🚀 Getting Started

### Prerequisites
- Node.js 18+ (for frontend)
- Python 3.8+ (for backend)
- PostgreSQL database
- AWS S3 bucket (for audio storage)
- Nginx (for production deployment)

### Frontend Setup
```bash
cd Record_Audio_FE
npm install
npm run dev     # Development server
npm run build   # Production build
```

### Backend Setup
```bash
cd Record_BE
python -m venv venv
source venv/bin/activate  # On Windows: venv\Scripts\activate
pip install -r requirements.txt
uvicorn main:app --reload --port 8001
```

### Environment Variables
Create `.env` file in `Record_BE/`:
```env
DATABASE_URL=postgresql://user:password@localhost/dbname
AWS_ACCESS_KEY_ID=your_access_key
AWS_SECRET_ACCESS_KEY=your_secret_key
S3_BUCKET_NAME=your_bucket_name
```

## 🔧 Configuration

### Database Setup
1. Create PostgreSQL database
2. Run migrations (if using Alembic)
3. Configure connection in `services/database.py`

### AWS S3 Setup
1. Create S3 bucket
2. Configure CORS policy
3. Set up IAM user with appropriate permissions
4. Update credentials in environment variables

### Nginx Configuration
```nginx
server {
    listen 5024 ssl;
    server_name your-domain.com;
    
    # SSL certificates
    ssl_certificate /path/to/cert.pem;
    ssl_certificate_key /path/to/key.pem;
    
    # Frontend static files
    root /path/to/Record_Audio_FE/dist;
    index index.html;
    
    # API proxy
    location /api/ {
        proxy_pass http://localhost:8001/;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }
    
    # SPA routing
    location / {
        try_files $uri $uri/ /index.html;
    }
}
```

## 📊 API Endpoints

### Audio Management
- `POST /api/audio_upload` - Upload recorded audio
- `POST /api/get_audio_playback_url` - Get audio playback URL
- `GET /api/get_phrases` - Get phrase sets

### Patient & SLP Management
- `POST /api/get_patients` - Get patient list
- `POST /api/get_patient_progress` - Get patient progress
- `POST /api/send_completion_email` - Send completion notifications

### LLM Integration
- `POST /api/analyze_speech` - Analyze recorded speech
- `POST /api/generate_report` - Generate progress reports

## 🎨 UI Components

### Recording Interface
- **Modern Design**: Glassmorphism effects with gradient backgrounds
- **Recording Timer**: Real-time duration display
- **Control Buttons**: Start, pause, resume, stop recording
- **Status Alerts**: Visual feedback for recording states
- **Progress Tracking**: Visual completion indicators
- **Audio Player**: Built-in playback controls

### Dashboard
- **Patient Cards**: Visual patient overview
- **Progress Charts**: Session completion tracking
- **Session Management**: Start and manage recording sessions
- **Navigation**: Intuitive menu and routing

## 🔒 Security Features

- **Environment Variables**: Sensitive data in `.env` files
- **CORS Configuration**: Proper cross-origin setup
- **SSL/TLS**: HTTPS encryption in production
- **Input Validation**: Pydantic models for API validation
- **SQL Injection Prevention**: AsyncPG with parameterized queries

## 📈 Performance Optimizations

- **React Optimizations**: useCallback hooks, memoization
- **Audio Compression**: Efficient audio format selection
- **Lazy Loading**: Component and route-based code splitting
- **Caching**: Browser and server-side caching strategies
- **Database Indexing**: Optimized database queries

## 🐛 Troubleshooting

### Common Issues

1. **Audio Not Loading**
   - Check AWS S3 credentials
   - Verify CORS configuration
   - Check audio file permissions

2. **Database Connection**
   - Verify PostgreSQL is running
   - Check connection string format
   - Ensure database exists

3. **Frontend Build Issues**
   - Clear node_modules and reinstall
   - Check Node.js version compatibility
   - Verify environment variables

4. **Nginx Configuration**
   - Test configuration: `nginx -t`
   - Check file permissions
   - Verify SSL certificate paths

## 🤝 Contributing

1. Fork the repository
2. Create feature branch: `git checkout -b feature-name`
3. Commit changes: `git commit -m "Add feature description"`
4. Push to branch: `git push origin feature-name`
5. Submit pull request

## 📝 License

This project is proprietary software. All rights reserved.

## 📞 Support

For support and questions, please contact the development team or create an issue in the repository.

---

**SpeechAid** - Empowering speech therapy through technology 🎙️✨
