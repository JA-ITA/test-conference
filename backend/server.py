from fastapi import FastAPI, APIRouter, HTTPException, Depends, status, BackgroundTasks
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field, EmailStr
from typing import List, Optional, Dict, Any
import uuid
from datetime import datetime, timedelta
import bcrypt
import jwt
from jwt.exceptions import ExpiredSignatureError, InvalidTokenError
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
import smtplib
import secrets
import asyncio
from enum import Enum

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# JWT Configuration
JWT_SECRET = os.getenv('JWT_SECRET', 'your-secret-key-for-local-network')
JWT_ALGORITHM = 'HS256'
JWT_EXPIRATION_HOURS = 24

# Email Configuration
SMTP_SERVER = os.getenv('SMTP_SERVER', 'smtp.gmail.com')
SMTP_PORT = int(os.getenv('SMTP_PORT', '587'))
SMTP_USERNAME = os.getenv('SMTP_USERNAME', '')
SMTP_PASSWORD = os.getenv('SMTP_PASSWORD', '')
FROM_EMAIL = os.getenv('FROM_EMAIL', 'noreply@company.com')

# Create the main app without a prefix
app = FastAPI(title="Conference Room Booking System", version="2.0.0")

# Create a router with the /api prefix
api_router = APIRouter(prefix="/api")

# Security
security = HTTPBearer()

# Enums
class UserRole(str, Enum):
    ADMIN = "admin"
    USER = "user"

class MeetingStatus(str, Enum):
    CONFIRMED = "confirmed"
    CANCELLED = "cancelled"
    RESCHEDULED = "rescheduled"

class NotificationType(str, Enum):
    MEETING_CREATED = "meeting_created"
    MEETING_CANCELLED = "meeting_cancelled"
    MEETING_RESCHEDULED = "meeting_rescheduled"
    MEETING_REMINDER = "meeting_reminder"
    MEETING_INVITATION = "meeting_invitation"
    CUSTOM = "custom"

class AuditAction(str, Enum):
    USER_LOGIN = "user_login"
    USER_LOGOUT = "user_logout"
    USER_CREATED = "user_created"
    USER_UPDATED = "user_updated"
    USER_DELETED = "user_deleted"
    MEETING_CREATED = "meeting_created"
    MEETING_UPDATED = "meeting_updated"
    MEETING_DELETED = "meeting_deleted"
    ROOM_CREATED = "room_created"
    ROOM_UPDATED = "room_updated"
    ROOM_DELETED = "room_deleted"

# Enhanced Pydantic Models
class UserStatus(str, Enum):
    PENDING = "pending"
    APPROVED = "approved"
    REJECTED = "rejected"
    INACTIVE = "inactive"

class User(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    email: EmailStr
    full_name: str
    role: UserRole = UserRole.USER
    status: UserStatus = UserStatus.PENDING
    is_active: bool = True
    last_login: Optional[datetime] = None
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)
    approved_by: Optional[str] = None
    approved_at: Optional[datetime] = None

class UserCreate(BaseModel):
    email: EmailStr
    password: str = Field(min_length=6)
    full_name: str
    role: UserRole = UserRole.USER

class UserUpdate(BaseModel):
    full_name: Optional[str] = None
    role: Optional[UserRole] = None
    status: Optional[UserStatus] = None
    is_active: Optional[bool] = None

class UserApproval(BaseModel):
    user_id: str
    status: UserStatus  # approved or rejected
    reason: Optional[str] = None

class PasswordChange(BaseModel):
    current_password: str
    new_password: str = Field(min_length=6)

class AdminPasswordReset(BaseModel):
    user_id: str
    new_password: str = Field(min_length=6)

class UserLogin(BaseModel):
    email: EmailStr
    password: str

class PasswordReset(BaseModel):
    email: EmailStr

class PasswordResetConfirm(BaseModel):
    token: str
    new_password: str = Field(min_length=6)

class Location(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    address: str
    description: Optional[str] = None
    is_active: bool = True
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)

class LocationCreate(BaseModel):
    name: str
    address: str
    description: Optional[str] = None

class LocationUpdate(BaseModel):
    name: Optional[str] = None
    address: Optional[str] = None
    description: Optional[str] = None
    is_active: Optional[bool] = None

class RoomEquipment(BaseModel):
    name: str
    quantity: int

class Room(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    location_id: str
    capacity: int
    description: Optional[str] = None
    equipment: List[RoomEquipment] = []
    features: List[str] = []
    is_active: bool = True
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)

class RoomCreate(BaseModel):
    name: str
    location_id: str
    capacity: int
    description: Optional[str] = None
    equipment: List[RoomEquipment] = []
    features: List[str] = []

class RoomUpdate(BaseModel):
    name: Optional[str] = None
    capacity: Optional[int] = None
    description: Optional[str] = None
    equipment: Optional[List[RoomEquipment]] = None
    features: Optional[List[str]] = None
    is_active: Optional[bool] = None

class Equipment(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    location_id: str
    quantity_available: int
    description: Optional[str] = None
    is_available: bool = True
    created_at: datetime = Field(default_factory=datetime.utcnow)

class EquipmentCreate(BaseModel):
    name: str
    location_id: str
    quantity_available: int
    description: Optional[str] = None

class Invitee(BaseModel):
    email: EmailStr
    name: Optional[str] = None
    rsvp_status: Optional[str] = None  # pending, accepted, declined

class CateringItem(BaseModel):
    item_type: str  # coffee_break, lunch, supper
    quantity: int
    notes: Optional[str] = None

class EquipmentRequest(BaseModel):
    equipment_id: str
    quantity: int

class Meeting(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    organizer_id: str
    organizer_name: str
    title: str
    description: Optional[str] = None
    notes: Optional[str] = None  # Meeting agenda/notes
    room_id: str
    start_time: datetime
    end_time: datetime
    invitees: List[Invitee] = []
    catering_requests: List[CateringItem] = []
    equipment_requests: List[EquipmentRequest] = []
    custom_field_values: Dict[str, Any] = {}  # Store custom field values
    status: MeetingStatus = MeetingStatus.CONFIRMED
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)

class MeetingCreate(BaseModel):
    title: str
    description: Optional[str] = None
    notes: Optional[str] = None
    room_id: str
    start_time: datetime
    end_time: datetime
    invitees: List[Invitee] = []
    catering_requests: List[CateringItem] = []
    equipment_requests: List[EquipmentRequest] = []
    custom_field_values: Dict[str, Any] = {}  # Support custom fields

class MeetingUpdate(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    notes: Optional[str] = None
    room_id: Optional[str] = None
    start_time: Optional[datetime] = None
    end_time: Optional[datetime] = None
    invitees: Optional[List[Invitee]] = None
    catering_requests: Optional[List[CateringItem]] = None
    equipment_requests: Optional[List[EquipmentRequest]] = None
    custom_field_values: Optional[Dict[str, Any]] = None  # Support custom fields

class NotificationTemplate(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    type: NotificationType
    subject: str
    body: str
    is_active: bool = True
    created_at: datetime = Field(default_factory=datetime.utcnow)

class NotificationTemplateCreate(BaseModel):
    type: NotificationType
    subject: str
    body: str

class CustomNotification(BaseModel):
    recipients: List[EmailStr]
    subject: str
    body: str

class RoomAvailabilitySlot(BaseModel):
    start_time: datetime
    end_time: datetime
    is_available: bool
    meeting_title: Optional[str] = None
    organizer: Optional[str] = None

class AlternativeTimeSlot(BaseModel):
    room_id: str
    room_name: str
    location_name: str
    start_time: datetime
    end_time: datetime
    duration_hours: int

class RoomAvailabilityResponse(BaseModel):
    room_id: str
    room_name: str
    location_name: str
    date: str
    slots: List[RoomAvailabilitySlot]
    alternative_times: List[AlternativeTimeSlot] = []

class AuditLog(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: Optional[str] = None
    user_email: Optional[str] = None
    action: AuditAction
    resource_type: Optional[str] = None  # meeting, user, room, etc.
    resource_id: Optional[str] = None
    details: Optional[Dict[str, Any]] = None
    ip_address: Optional[str] = None
    user_agent: Optional[str] = None
    timestamp: datetime = Field(default_factory=datetime.utcnow)

# Utility Functions
def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode('utf-8'), bcrypt.gensalt()).decode('utf-8')

def verify_password(password: str, hashed: str) -> bool:
    return bcrypt.checkpw(password.encode('utf-8'), hashed.encode('utf-8'))

def create_access_token(data: dict) -> str:
    to_encode = data.copy()
    expire = datetime.utcnow() + timedelta(hours=JWT_EXPIRATION_HOURS)
    to_encode.update({"exp": expire})
    encoded_jwt = jwt.encode(to_encode, JWT_SECRET, algorithm=JWT_ALGORITHM)
    return encoded_jwt

def create_reset_token() -> str:
    return secrets.token_urlsafe(32)

async def log_audit_action(
    action: AuditAction,
    user_id: Optional[str] = None,
    user_email: Optional[str] = None,
    resource_type: Optional[str] = None,
    resource_id: Optional[str] = None,
    details: Optional[Dict[str, Any]] = None,
    ip_address: Optional[str] = None,
    user_agent: Optional[str] = None
):
    """Log an audit action to the database"""
    audit_log = AuditLog(
        user_id=user_id,
        user_email=user_email,
        action=action,
        resource_type=resource_type,
        resource_id=resource_id,
        details=details,
        ip_address=ip_address,
        user_agent=user_agent
    )
    await db.audit_logs.insert_one(audit_log.dict())

async def send_email(to_email: str, subject: str, body: str, is_html: bool = False):
    """Send email notification"""
    if not SMTP_USERNAME or not SMTP_PASSWORD:
        print(f"Email sending disabled - would send to {to_email}: {subject}")
        return
    
    try:
        msg = MIMEMultipart('alternative')
        msg['Subject'] = subject
        msg['From'] = FROM_EMAIL
        msg['To'] = to_email

        if is_html:
            part = MIMEText(body, 'html')
        else:
            part = MIMEText(body, 'plain')
        
        msg.attach(part)

        server = smtplib.SMTP(SMTP_SERVER, SMTP_PORT)
        server.starttls()
        server.login(SMTP_USERNAME, SMTP_PASSWORD)
        server.send_message(msg)
        server.quit()
        
        print(f"Email sent successfully to {to_email}")
    except Exception as e:
        print(f"Failed to send email to {to_email}: {str(e)}")

async def get_notification_template(notification_type: NotificationType) -> Optional[NotificationTemplate]:
    """Get notification template by type"""
    template = await db.notification_templates.find_one({"type": notification_type, "is_active": True})
    if template:
        return NotificationTemplate(**template)
    return None

async def send_meeting_notification(
    meeting: Meeting,
    notification_type: NotificationType,
    recipients: List[str],
    additional_context: Dict[str, Any] = None
):
    """Send meeting-related notification"""
    template = await get_notification_template(notification_type)
    if not template:
        return

    # Get room and location info
    room = await db.rooms.find_one({"id": meeting.room_id})
    location = None
    if room:
        location = await db.locations.find_one({"id": room["location_id"]})

    context = {
        "meeting_title": meeting.title,
        "organizer_name": meeting.organizer_name,
        "start_time": meeting.start_time.strftime("%Y-%m-%d %H:%M"),
        "end_time": meeting.end_time.strftime("%Y-%m-%d %H:%M"),
        "room_name": room["name"] if room else "Unknown Room",
        "location_name": location["name"] if location else "Unknown Location",
        "meeting_notes": meeting.notes or "",
        **(additional_context or {})
    }

    # Replace placeholders in template
    subject = template.subject.format(**context)
    body = template.body.format(**context)

    # Send to all recipients
    for recipient in recipients:
        await send_email(recipient, subject, body)

async def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(security)):
    try:
        payload = jwt.decode(credentials.credentials, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        user_id: str = payload.get("sub")
        if user_id is None:
            raise HTTPException(status_code=401, detail="Invalid authentication credentials")
        
        user = await db.users.find_one({"id": user_id})
        if user is None:
            raise HTTPException(status_code=401, detail="User not found")
        
        if not user.get('is_active', True):
            raise HTTPException(status_code=401, detail="Account is inactive")
        
        return User(**user)
    except ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expired")
    except InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid token")

async def get_admin_user(current_user: User = Depends(get_current_user)):
    if current_user.role != UserRole.ADMIN:
        raise HTTPException(status_code=403, detail="Admin access required")
    return current_user

# Initialize default data and templates
async def initialize_default_data():
    # Create default admin user (force recreate to fix password issues)
    admin_exists = await db.users.find_one({"email": "admin@company.com"})
    if admin_exists:
        # Delete and recreate to ensure correct password
        await db.users.delete_one({"email": "admin@company.com"})
    
    admin_user = UserCreate(
        email="admin@company.com",
        password="admin123",
        full_name="System Administrator",
        role=UserRole.ADMIN
    )
    hashed_password = hash_password(admin_user.password)
    user_dict = admin_user.dict()
    user_dict['password'] = hashed_password
    user_dict['status'] = UserStatus.APPROVED  # Admin is pre-approved
    user_dict['approved_at'] = datetime.utcnow()
    user_obj = User(**{k: v for k, v in user_dict.items() if k != 'password'})
    user_dict.update(user_obj.dict())
    await db.users.insert_one(user_dict)
    logger.info("Admin user created/recreated successfully")
    
    # Migrate existing bookings to new meeting format
    await migrate_bookings_to_meetings()
    
    # Create default locations
    locations_data = [
        {"name": "Maxfield Office", "address": "Maxfield Avenue, Kingston", "description": "Main office location"},
        {"name": "New Kingston Office Board Room", "address": "New Kingston, Kingston", "description": "Executive board room"}
    ]
    
    for loc_data in locations_data:
        existing = await db.locations.find_one({"name": loc_data["name"]})
        if not existing:
            location = Location(**loc_data)
            result = await db.locations.insert_one(location.dict())
            logger.info(f"Created location: {location.name} with ID: {location.id}")
            
            # Add default rooms for each location
            room_equipment = [
                RoomEquipment(name="Projector", quantity=1),
                RoomEquipment(name="Whiteboard", quantity=1),
                RoomEquipment(name="Video Conference System", quantity=1)
            ]
            
            room = Room(
                name=f"{loc_data['name']} - Conference Room",
                location_id=location.id,
                capacity=12,
                description="Main conference room",
                equipment=room_equipment,
                features=["Air Conditioning", "Wi-Fi", "Power Outlets"]
            )
            room_result = await db.rooms.insert_one(room.dict())
            logger.info(f"Created room: {room.name} with ID: {room.id}")
            
            # Add default equipment
            equipment_items = [
                {"name": "Projector", "quantity_available": 2},
                {"name": "Laptop", "quantity_available": 5},
                {"name": "Easel", "quantity_available": 3},
                {"name": "Flip Chart", "quantity_available": 10},
                {"name": "Markers", "quantity_available": 20},
                {"name": "Erasers", "quantity_available": 15}
            ]
            
            for eq_data in equipment_items:
                equipment = Equipment(
                    name=eq_data["name"],
                    location_id=location.id,
                    quantity_available=eq_data["quantity_available"]
                )
                await db.equipment.insert_one(equipment.dict())
            
            logger.info(f"Created {len(equipment_items)} equipment items for {location.name}")
        else:
            logger.info(f"Location {loc_data['name']} already exists")

    # Create default notification templates
    templates = [
        {
            "type": NotificationType.MEETING_CREATED,
            "subject": "Meeting Confirmation: {meeting_title}",
            "body": """Dear Team,

Your meeting has been successfully booked:

Meeting: {meeting_title}
Organizer: {organizer_name}
Date & Time: {start_time} - {end_time}
Location: {room_name}, {location_name}

Notes: {meeting_notes}

Thank you for using our booking system.

Best regards,
Conference Room Booking System"""
        },
        {
            "type": NotificationType.MEETING_CANCELLED,
            "subject": "Meeting Cancelled: {meeting_title}",
            "body": """Dear Team,

The following meeting has been cancelled:

Meeting: {meeting_title}
Organizer: {organizer_name}
Date & Time: {start_time} - {end_time}
Location: {room_name}, {location_name}

We apologize for any inconvenience.

Best regards,
Conference Room Booking System"""
        },
        {
            "type": NotificationType.MEETING_RESCHEDULED,
            "subject": "Meeting Rescheduled: {meeting_title}",
            "body": """Dear Team,

The following meeting has been rescheduled:

Meeting: {meeting_title}
Organizer: {organizer_name}
New Date & Time: {start_time} - {end_time}
Location: {room_name}, {location_name}

Please update your calendar accordingly.

Best regards,
Conference Room Booking System"""
        },
        {
            "type": NotificationType.MEETING_REMINDER,
            "subject": "Meeting Reminder: {meeting_title}",
            "body": """Dear Team,

This is a reminder for your upcoming meeting:

Meeting: {meeting_title}
Organizer: {organizer_name}
Date & Time: {start_time} - {end_time}
Location: {room_name}, {location_name}

Notes: {meeting_notes}

See you there!

Best regards,
Conference Room Booking System"""
        }
    ]

    for template_data in templates:
        existing = await db.notification_templates.find_one({"type": template_data["type"]})
        if not existing:
            template = NotificationTemplate(**template_data)
            await db.notification_templates.insert_one(template.dict())

async def migrate_bookings_to_meetings():
    """Migrate existing bookings to new meeting format"""
    try:
        # Find all bookings that need migration (have user_id but no organizer_id)
        bookings = await db.bookings.find({"user_id": {"$exists": True}, "organizer_id": {"$exists": False}}).to_list(1000)
        
        for booking in bookings:
            # Get user info for organizer details
            user = await db.users.find_one({"id": booking["user_id"]})
            if user:
                # Update booking with new fields
                update_data = {
                    "organizer_id": booking["user_id"],
                    "organizer_name": user.get("full_name", "Unknown User"),
                    "invitees": booking.get("invitees", []),
                    "notes": booking.get("notes", ""),
                    "status": booking.get("status", MeetingStatus.CONFIRMED)
                }
                
                # Remove old user_id field and add new fields
                await db.bookings.update_one(
                    {"_id": booking["_id"]},
                    {
                        "$set": update_data,
                        "$unset": {"user_id": ""}
                    }
                )
        
        if bookings:
            logger.info(f"Migrated {len(bookings)} bookings to new meeting format")
    except Exception as e:
        logger.error(f"Error migrating bookings: {str(e)}")

async def convert_booking_to_meeting(booking_data):
    """Convert old booking format to new meeting format for backward compatibility"""
    # Handle backward compatibility for old booking format
    if "user_id" in booking_data and "organizer_id" not in booking_data:
        user = await db.users.find_one({"id": booking_data["user_id"]})
        booking_data["organizer_id"] = booking_data.pop("user_id")
        booking_data["organizer_name"] = user.get("full_name", "Unknown User") if user else "Unknown User"
    
    # Set defaults for new fields if missing
    booking_data.setdefault("invitees", [])
    booking_data.setdefault("notes", "")
    booking_data.setdefault("status", MeetingStatus.CONFIRMED)
    
    return Meeting(**booking_data)

# Authentication Routes
@api_router.post("/auth/register", response_model=dict)
async def register(user_data: UserCreate, background_tasks: BackgroundTasks):
    # Check if user already exists
    existing_user = await db.users.find_one({"email": user_data.email})
    if existing_user:
        raise HTTPException(status_code=400, detail="Email already registered")
    
    # Hash password and create user (pending approval)
    hashed_password = hash_password(user_data.password)
    user_dict = user_data.dict()
    user_dict['password'] = hashed_password
    user_dict['status'] = UserStatus.PENDING  # Requires admin approval
    user_obj = User(**{k: v for k, v in user_dict.items() if k != 'password'})
    user_dict.update(user_obj.dict())
    
    await db.users.insert_one(user_dict)
    
    # Log audit action
    background_tasks.add_task(
        log_audit_action,
        action=AuditAction.USER_CREATED,
        user_id=user_obj.id,
        user_email=user_obj.email,
        resource_type="user",
        resource_id=user_obj.id,
        details={"status": "pending_approval"}
    )
    
    # Notify admins about new registration
    background_tasks.add_task(
        notify_admins_new_registration,
        user_obj
    )
    
    return {
        "message": "Registration successful! Your account is pending admin approval.",
        "user_id": user_obj.id,
        "status": "pending_approval"
    }

async def notify_admins_new_registration(user: User):
    """Notify all admins about new user registration"""
    admins = await db.users.find({"role": "admin", "is_active": True}).to_list(100)
    admin_emails = [admin["email"] for admin in admins]
    
    subject = f"New User Registration: {user.full_name}"
    body = f"""
A new user has registered and is awaiting approval:

Name: {user.full_name}
Email: {user.email}
Registration Date: {user.created_at.strftime('%Y-%m-%d %H:%M')}

Please log in to the admin panel to approve or reject this user.
"""
    
    for email in admin_emails:
        await send_email(email, subject, body)

@api_router.post("/auth/approve-user")
async def approve_user(
    approval_data: UserApproval,
    current_user: User = Depends(get_admin_user),
    background_tasks: BackgroundTasks = BackgroundTasks()
):
    """Approve or reject a pending user registration"""
    user = await db.users.find_one({"id": approval_data.user_id})
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    
    if user["status"] != UserStatus.PENDING:
        raise HTTPException(status_code=400, detail="User is not pending approval")
    
    # Update user status
    update_data = {
        "status": approval_data.status,
        "updated_at": datetime.utcnow()
    }
    
    if approval_data.status == UserStatus.APPROVED:
        update_data["approved_by"] = current_user.id
        update_data["approved_at"] = datetime.utcnow()
        update_data["is_active"] = True
    else:
        update_data["is_active"] = False
    
    await db.users.update_one({"id": approval_data.user_id}, {"$set": update_data})
    
    # Log audit action
    background_tasks.add_task(
        log_audit_action,
        action=AuditAction.USER_UPDATED,
        user_id=current_user.id,
        user_email=current_user.email,
        resource_type="user",
        resource_id=approval_data.user_id,
        details={
            "action": "user_approval",
            "status": approval_data.status,
            "reason": approval_data.reason
        }
    )
    
    # Send notification to user
    background_tasks.add_task(
        send_approval_notification,
        user["email"],
        user["full_name"],
        approval_data.status,
        approval_data.reason
    )
    
    return {"message": f"User {approval_data.status} successfully"}

async def send_approval_notification(email: str, name: str, status: UserStatus, reason: Optional[str]):
    """Send approval/rejection notification to user"""
    if status == UserStatus.APPROVED:
        subject = "Account Approved - Conference Room Booking System"
        body = f"""
Dear {name},

Your account has been approved! You can now log in to the Conference Room Booking System.

Best regards,
Conference Room Booking System
"""
    else:
        subject = "Account Registration Update - Conference Room Booking System"
        body = f"""
Dear {name},

We regret to inform you that your account registration has been rejected.

{f"Reason: {reason}" if reason else ""}

If you have any questions, please contact your administrator.

Best regards,
Conference Room Booking System
"""
    
    await send_email(email, subject, body)

@api_router.post("/auth/login", response_model=dict)
async def login(user_data: UserLogin, background_tasks: BackgroundTasks):
    # Find user
    user = await db.users.find_one({"email": user_data.email})
    if not user:
        logger.warning(f"Login attempt for non-existent user: {user_data.email}")
        raise HTTPException(status_code=401, detail="Invalid email or password")
    
    if not verify_password(user_data.password, user['password']):
        logger.warning(f"Invalid password for user: {user_data.email}")
        raise HTTPException(status_code=401, detail="Invalid email or password")
    
    if not user.get('is_active', True):
        logger.warning(f"Login attempt for inactive user: {user_data.email}")
        raise HTTPException(status_code=401, detail="Account is inactive")
    
    # Check if user is approved
    if user.get('status') == UserStatus.PENDING:
        raise HTTPException(status_code=401, detail="Account is pending admin approval")
    
    if user.get('status') == UserStatus.REJECTED:
        raise HTTPException(status_code=401, detail="Account registration was rejected")
    
    # Update last login
    await db.users.update_one(
        {"id": user["id"]},
        {"$set": {"last_login": datetime.utcnow()}}
    )
    
    # Log audit action
    background_tasks.add_task(
        log_audit_action,
        action=AuditAction.USER_LOGIN,
        user_id=user["id"],
        user_email=user["email"]
    )
    
    # Create access token
    access_token = create_access_token(data={"sub": user['id']})
    user_obj = User(**user)
    
    logger.info(f"Successful login for user: {user_data.email}")
    
    return {
        "access_token": access_token,
        "token_type": "bearer",
        "user": user_obj
    }

@api_router.post("/auth/logout")
async def logout(current_user: User = Depends(get_current_user), background_tasks: BackgroundTasks = BackgroundTasks()):
    # Log audit action
    background_tasks.add_task(
        log_audit_action,
        action=AuditAction.USER_LOGOUT,
        user_id=current_user.id,
        user_email=current_user.email
    )
    return {"message": "Logged out successfully"}

@api_router.get("/auth/me", response_model=User)
async def get_current_user_info(current_user: User = Depends(get_current_user)):
    return current_user

@api_router.post("/auth/change-password")
async def change_password(
    password_data: PasswordChange,
    current_user: User = Depends(get_current_user),
    background_tasks: BackgroundTasks = BackgroundTasks()
):
    # Verify current password
    user = await db.users.find_one({"id": current_user.id})
    if not verify_password(password_data.current_password, user['password']):
        raise HTTPException(status_code=400, detail="Current password is incorrect")
    
    # Update password
    hashed_password = hash_password(password_data.new_password)
    await db.users.update_one(
        {"id": current_user.id},
        {"$set": {"password": hashed_password, "updated_at": datetime.utcnow()}}
    )
    
    # Log audit action
    background_tasks.add_task(
        log_audit_action,
        action=AuditAction.USER_UPDATED,
        user_id=current_user.id,
        user_email=current_user.email,
        resource_type="user",
        resource_id=current_user.id,
        details={"action": "password_changed"}
    )
    
    return {"message": "Password changed successfully"}

@api_router.post("/auth/admin-reset-password")
async def admin_reset_password(
    reset_data: AdminPasswordReset,
    current_user: User = Depends(get_admin_user),
    background_tasks: BackgroundTasks = BackgroundTasks()
):
    # Find target user
    target_user = await db.users.find_one({"id": reset_data.user_id})
    if not target_user:
        raise HTTPException(status_code=404, detail="User not found")
    
    # Update password
    hashed_password = hash_password(reset_data.new_password)
    await db.users.update_one(
        {"id": reset_data.user_id},
        {"$set": {"password": hashed_password, "updated_at": datetime.utcnow()}}
    )
    
    # Log audit action
    background_tasks.add_task(
        log_audit_action,
        action=AuditAction.USER_UPDATED,
        user_id=current_user.id,
        user_email=current_user.email,
        resource_type="user",
        resource_id=reset_data.user_id,
        details={"action": "admin_password_reset", "target_user": target_user["email"]}
    )
    
    return {"message": "Password reset successfully"}

@api_router.post("/auth/password-reset")
async def request_password_reset(reset_data: PasswordReset):
    user = await db.users.find_one({"email": reset_data.email})
    if not user:
        # Don't reveal if email exists or not
        return {"message": "If the email exists, a reset link has been sent"}
    
    # Generate reset token
    reset_token = create_reset_token()
    
    # Store reset token in database with expiration
    await db.password_resets.insert_one({
        "email": reset_data.email,
        "token": reset_token,
        "created_at": datetime.utcnow(),
        "expires_at": datetime.utcnow() + timedelta(hours=1)
    })
    
    # Send reset email (in production, you would send an actual email)
    reset_link = f"http://localhost:3000/reset-password?token={reset_token}"
    await send_email(
        reset_data.email,
        "Password Reset Request",
        f"Click here to reset your password: {reset_link}"
    )
    
    return {"message": "Reset link sent to your email"}

@api_router.post("/auth/password-reset-confirm")
async def confirm_password_reset(reset_data: PasswordResetConfirm):
    # Find valid reset token
    reset_request = await db.password_resets.find_one({
        "token": reset_data.token,
        "expires_at": {"$gt": datetime.utcnow()}
    })
    
    if not reset_request:
        raise HTTPException(status_code=400, detail="Invalid or expired reset token")
    
    # Update user password
    hashed_password = hash_password(reset_data.new_password)
    await db.users.update_one(
        {"email": reset_request["email"]},
        {"$set": {"password": hashed_password, "updated_at": datetime.utcnow()}}
    )
    
    # Delete used reset token
    await db.password_resets.delete_one({"token": reset_data.token})
    
    return {"message": "Password reset successfully"}

# Enhanced User Management Routes
@api_router.get("/users", response_model=List[User])
async def get_users(
    page: int = 1,
    limit: int = 50,
    search: Optional[str] = None,
    status: Optional[UserStatus] = None,
    current_user: User = Depends(get_admin_user)
):
    skip = (page - 1) * limit
    query = {}
    
    if search:
        query["$or"] = [
            {"full_name": {"$regex": search, "$options": "i"}},
            {"email": {"$regex": search, "$options": "i"}}
        ]
    
    if status:
        query["status"] = status
    
    users = await db.users.find(query).skip(skip).limit(limit).to_list(limit)
    return [User(**user) for user in users]

@api_router.get("/users/pending-approval", response_model=List[User])
async def get_pending_users(current_user: User = Depends(get_admin_user)):
    """Get all users pending approval"""
    users = await db.users.find({"status": UserStatus.PENDING}).to_list(100)
    return [User(**user) for user in users]

@api_router.put("/users/{user_id}", response_model=User)
async def update_user(
    user_id: str,
    user_update: UserUpdate,
    current_user: User = Depends(get_admin_user),
    background_tasks: BackgroundTasks = BackgroundTasks()
):
    update_data = {k: v for k, v in user_update.dict().items() if v is not None}
    update_data["updated_at"] = datetime.utcnow()
    
    result = await db.users.update_one({"id": user_id}, {"$set": update_data})
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="User not found")
    
    updated_user = await db.users.find_one({"id": user_id})
    
    # Log audit action
    background_tasks.add_task(
        log_audit_action,
        action=AuditAction.USER_UPDATED,
        user_id=current_user.id,
        user_email=current_user.email,
        resource_type="user",
        resource_id=user_id,
        details={"updated_fields": list(update_data.keys())}
    )
    
    return User(**updated_user)

@api_router.delete("/users/{user_id}")
async def delete_user(
    user_id: str,
    current_user: User = Depends(get_admin_user),
    background_tasks: BackgroundTasks = BackgroundTasks()
):
    # Get user info for audit log
    target_user = await db.users.find_one({"id": user_id})
    if not target_user:
        raise HTTPException(status_code=404, detail="User not found")
    
    result = await db.users.delete_one({"id": user_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="User not found")
    
    # Log audit action
    background_tasks.add_task(
        log_audit_action,
        action=AuditAction.USER_DELETED,
        user_id=current_user.id,
        user_email=current_user.email,
        resource_type="user",
        resource_id=user_id,
        details={"deleted_user": target_user["email"]}
    )
    
    return {"message": "User deleted successfully"}

# Enhanced Location Management Routes
@api_router.get("/locations", response_model=List[Location])
async def get_locations(
    include_inactive: bool = False,
    current_user: User = Depends(get_current_user)
):
    query = {} if include_inactive else {"is_active": True}
    locations = await db.locations.find(query).to_list(1000)
    return [Location(**location) for location in locations]

@api_router.post("/locations", response_model=Location)
async def create_location(
    location_data: LocationCreate,
    current_user: User = Depends(get_admin_user),
    background_tasks: BackgroundTasks = BackgroundTasks()
):
    location = Location(**location_data.dict())
    await db.locations.insert_one(location.dict())
    
    # Log audit action
    background_tasks.add_task(
        log_audit_action,
        action=AuditAction.ROOM_CREATED,
        user_id=current_user.id,
        user_email=current_user.email,
        resource_type="location",
        resource_id=location.id,
        details={"location_name": location.name}
    )
    
    return location

@api_router.put("/locations/{location_id}", response_model=Location)
async def update_location(
    location_id: str,
    location_data: LocationUpdate,
    current_user: User = Depends(get_admin_user),
    background_tasks: BackgroundTasks = BackgroundTasks()
):
    update_data = {k: v for k, v in location_data.dict().items() if v is not None}
    update_data["updated_at"] = datetime.utcnow()
    
    result = await db.locations.update_one({"id": location_id}, {"$set": update_data})
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Location not found")
    
    updated_location = await db.locations.find_one({"id": location_id})
    
    # Log audit action
    background_tasks.add_task(
        log_audit_action,
        action=AuditAction.ROOM_UPDATED,
        user_id=current_user.id,
        user_email=current_user.email,
        resource_type="location",
        resource_id=location_id,
        details={"updated_fields": list(update_data.keys())}
    )
    
    return Location(**updated_location)

@api_router.delete("/locations/{location_id}")
async def delete_location(
    location_id: str,
    current_user: User = Depends(get_admin_user),
    background_tasks: BackgroundTasks = BackgroundTasks()
):
    # Check if location has active rooms
    active_rooms = await db.rooms.count_documents({"location_id": location_id, "is_active": True})
    if active_rooms > 0:
        raise HTTPException(status_code=400, detail="Cannot delete location with active rooms")
    
    result = await db.locations.delete_one({"id": location_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Location not found")
    
    # Log audit action
    background_tasks.add_task(
        log_audit_action,
        action=AuditAction.ROOM_DELETED,
        user_id=current_user.id,
        user_email=current_user.email,
        resource_type="location",
        resource_id=location_id
    )
    
    return {"message": "Location deleted successfully"}

# Enhanced Room Management Routes
@api_router.get("/rooms", response_model=List[Room])
async def get_rooms(
    location_id: Optional[str] = None,
    include_inactive: bool = False,
    current_user: User = Depends(get_current_user)
):
    query = {}
    if location_id:
        query["location_id"] = location_id
    if not include_inactive:
        query["is_active"] = True
    
    rooms = await db.rooms.find(query).to_list(1000)
    return [Room(**room) for room in rooms]

@api_router.get("/rooms/{room_id}", response_model=Room)
async def get_room(room_id: str, current_user: User = Depends(get_current_user)):
    room = await db.rooms.find_one({"id": room_id})
    if not room:
        raise HTTPException(status_code=404, detail="Room not found")
    return Room(**room)

@api_router.post("/rooms", response_model=Room)
async def create_room(
    room_data: RoomCreate,
    current_user: User = Depends(get_admin_user),
    background_tasks: BackgroundTasks = BackgroundTasks()
):
    # Verify location exists
    location = await db.locations.find_one({"id": room_data.location_id})
    if not location:
        raise HTTPException(status_code=404, detail="Location not found")
    
    room = Room(**room_data.dict())
    await db.rooms.insert_one(room.dict())
    
    # Log audit action
    background_tasks.add_task(
        log_audit_action,
        action=AuditAction.ROOM_CREATED,
        user_id=current_user.id,
        user_email=current_user.email,
        resource_type="room",
        resource_id=room.id,
        details={"room_name": room.name, "location_id": room.location_id}
    )
    
    return room

@api_router.put("/rooms/{room_id}", response_model=Room)
async def update_room(
    room_id: str,
    room_data: RoomUpdate,
    current_user: User = Depends(get_admin_user),
    background_tasks: BackgroundTasks = BackgroundTasks()
):
    update_data = {k: v for k, v in room_data.dict().items() if v is not None}
    update_data["updated_at"] = datetime.utcnow()
    
    result = await db.rooms.update_one({"id": room_id}, {"$set": update_data})
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Room not found")
    
    updated_room = await db.rooms.find_one({"id": room_id})
    
    # Log audit action
    background_tasks.add_task(
        log_audit_action,
        action=AuditAction.ROOM_UPDATED,
        user_id=current_user.id,
        user_email=current_user.email,
        resource_type="room",
        resource_id=room_id,
        details={"updated_fields": list(update_data.keys())}
    )
    
    return Room(**updated_room)

@api_router.delete("/rooms/{room_id}")
async def delete_room(
    room_id: str,
    current_user: User = Depends(get_admin_user),
    background_tasks: BackgroundTasks = BackgroundTasks()
):
    # Check if room has future bookings
    future_bookings = await db.bookings.count_documents({
        "room_id": room_id,
        "start_time": {"$gt": datetime.utcnow()},
        "status": MeetingStatus.CONFIRMED
    })
    
    if future_bookings > 0:
        raise HTTPException(status_code=400, detail="Cannot delete room with future bookings")
    
    result = await db.rooms.delete_one({"id": room_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Room not found")
    
    # Log audit action
    background_tasks.add_task(
        log_audit_action,
        action=AuditAction.ROOM_DELETED,
        user_id=current_user.id,
        user_email=current_user.email,
        resource_type="room",
        resource_id=room_id
    )
    
    return {"message": "Room deleted successfully"}

# Equipment Management Routes (existing functionality)
@api_router.get("/equipment", response_model=List[Equipment])
async def get_equipment(location_id: Optional[str] = None, current_user: User = Depends(get_current_user)):
    query = {"location_id": location_id} if location_id else {}
    equipment = await db.equipment.find(query).to_list(1000)
    return [Equipment(**eq) for eq in equipment]

@api_router.post("/equipment", response_model=Equipment)
async def create_equipment(equipment_data: EquipmentCreate, current_user: User = Depends(get_admin_user)):
    equipment = Equipment(**equipment_data.dict())
    await db.equipment.insert_one(equipment.dict())
    return equipment

# Enhanced Room Management with Soft Delete
@api_router.patch("/rooms/{room_id}/restore")
async def restore_room(
    room_id: str,
    current_user: User = Depends(get_admin_user),
    background_tasks: BackgroundTasks = BackgroundTasks()
):
    """Restore a previously deleted room"""
    result = await db.rooms.update_one(
        {"id": room_id}, 
        {"$set": {"is_active": True, "updated_at": datetime.utcnow()}}
    )
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Room not found")
    
    # Log audit action
    background_tasks.add_task(
        log_audit_action,
        action=AuditAction.ROOM_UPDATED,
        user_id=current_user.id,
        user_email=current_user.email,
        resource_type="room",
        resource_id=room_id,
        details={"action": "room_restored"}
    )
    
    return {"message": "Room restored successfully"}

@api_router.patch("/rooms/{room_id}/soft-delete")
async def soft_delete_room(
    room_id: str,
    current_user: User = Depends(get_admin_user),
    background_tasks: BackgroundTasks = BackgroundTasks()
):
    """Soft delete a room (mark as inactive instead of permanent deletion)"""
    result = await db.rooms.update_one(
        {"id": room_id}, 
        {"$set": {"is_active": False, "updated_at": datetime.utcnow()}}
    )
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Room not found")
    
    # Log audit action
    background_tasks.add_task(
        log_audit_action,
        action=AuditAction.ROOM_UPDATED,
        user_id=current_user.id,
        user_email=current_user.email,
        resource_type="room",
        resource_id=room_id,
        details={"action": "room_soft_deleted"}
    )
    
    return {"message": "Room deactivated successfully"}

# Custom Booking Fields Management
class CustomField(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    field_type: str  # text, number, select, checkbox, date, textarea
    label: str
    placeholder: Optional[str] = None
    required: bool = False
    options: List[str] = []  # For select fields
    is_active: bool = True
    created_at: datetime = Field(default_factory=datetime.utcnow)
    created_by: str

class CustomFieldCreate(BaseModel):
    name: str
    field_type: str
    label: str
    placeholder: Optional[str] = None
    required: bool = False
    options: List[str] = []

class CustomFieldUpdate(BaseModel):
    name: Optional[str] = None
    field_type: Optional[str] = None
    label: Optional[str] = None
    placeholder: Optional[str] = None
    required: Optional[bool] = None
    options: Optional[List[str]] = None
    is_active: Optional[bool] = None

@api_router.get("/custom-fields", response_model=List[CustomField])
async def get_custom_fields(
    include_inactive: bool = False,
    current_user: User = Depends(get_current_user)
):
    """Get all custom booking fields"""
    query = {} if include_inactive else {"is_active": True}
    fields = await db.custom_fields.find(query).to_list(1000)
    return [CustomField(**field) for field in fields]

@api_router.post("/custom-fields", response_model=CustomField)
async def create_custom_field(
    field_data: CustomFieldCreate,
    current_user: User = Depends(get_admin_user)
):
    """Create a new custom booking field"""
    custom_field = CustomField(**field_data.dict(), created_by=current_user.id)
    await db.custom_fields.insert_one(custom_field.dict())
    return custom_field

@api_router.put("/custom-fields/{field_id}", response_model=CustomField)
async def update_custom_field(
    field_id: str,
    field_data: CustomFieldUpdate,
    current_user: User = Depends(get_admin_user)
):
    """Update a custom booking field"""
    update_data = {k: v for k, v in field_data.dict().items() if v is not None}
    
    result = await db.custom_fields.update_one({"id": field_id}, {"$set": update_data})
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Custom field not found")
    
    updated_field = await db.custom_fields.find_one({"id": field_id})
    return CustomField(**updated_field)

@api_router.delete("/custom-fields/{field_id}")
async def delete_custom_field(
    field_id: str,
    current_user: User = Depends(get_admin_user)
):
    """Delete a custom booking field"""
    result = await db.custom_fields.delete_one({"id": field_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Custom field not found")
    
    return {"message": "Custom field deleted successfully"}

# Enhanced Meeting Management Routes
@api_router.get("/meetings", response_model=List[Meeting])
async def get_meetings(
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    room_id: Optional[str] = None,
    organizer_id: Optional[str] = None,
    search: Optional[str] = None,
    page: int = 1,
    limit: int = 50,
    current_user: User = Depends(get_current_user)
):
    skip = (page - 1) * limit
    query = {}
    
    # Non-admin users can only see their own meetings
    if current_user.role != UserRole.ADMIN:
        query["$or"] = [
            {"organizer_id": current_user.id},
            {"user_id": current_user.id}  # For backward compatibility
        ]
    elif organizer_id:
        query["organizer_id"] = organizer_id
    
    if room_id:
        query["room_id"] = room_id
    
    if start_date and end_date:
        query["start_time"] = {
            "$gte": datetime.fromisoformat(start_date),
            "$lte": datetime.fromisoformat(end_date)
        }
    
    if search:
        query["$or"] = [
            {"title": {"$regex": search, "$options": "i"}},
            {"organizer_name": {"$regex": search, "$options": "i"}},
            {"description": {"$regex": search, "$options": "i"}}
        ]
    
    meetings = await db.bookings.find(query).skip(skip).limit(limit).to_list(limit)
    
    # Convert each meeting, handling backward compatibility
    result_meetings = []
    for meeting in meetings:
        try:
            converted_meeting = await convert_booking_to_meeting(meeting)
            result_meetings.append(converted_meeting)
        except Exception as e:
            logger.error(f"Error converting meeting {meeting.get('id', 'unknown')}: {str(e)}")
            continue
    
    return result_meetings

@api_router.get("/meetings/{meeting_id}", response_model=Meeting)
async def get_meeting(meeting_id: str, current_user: User = Depends(get_current_user)):
    meeting = await db.bookings.find_one({"id": meeting_id})
    if not meeting:
        raise HTTPException(status_code=404, detail="Meeting not found")
    
    # Check permissions (handle both old and new format)
    user_can_access = (
        current_user.role == UserRole.ADMIN or 
        meeting.get("organizer_id") == current_user.id or
        meeting.get("user_id") == current_user.id  # Backward compatibility
    )
    
    if not user_can_access:
        raise HTTPException(status_code=403, detail="Permission denied")
    
    return await convert_booking_to_meeting(meeting)

@api_router.post("/meetings", response_model=Meeting)
async def create_meeting(
    meeting_data: MeetingCreate,
    current_user: User = Depends(get_current_user),
    background_tasks: BackgroundTasks = BackgroundTasks()
):
    # Check for conflicts
    conflicts = await db.bookings.find({
        "room_id": meeting_data.room_id,
        "status": MeetingStatus.CONFIRMED,
        "$or": [
            {
                "start_time": {"$lt": meeting_data.end_time},
                "end_time": {"$gt": meeting_data.start_time}
            }
        ]
    }).to_list(1000)
    
    if conflicts:
        raise HTTPException(status_code=400, detail="Room is already booked for this time period")
    
    # Create meeting
    meeting = Meeting(
        **meeting_data.dict(),
        organizer_id=current_user.id,
        organizer_name=current_user.full_name
    )
    await db.bookings.insert_one(meeting.dict())
    
    # Log audit action
    background_tasks.add_task(
        log_audit_action,
        action=AuditAction.MEETING_CREATED,
        user_id=current_user.id,
        user_email=current_user.email,
        resource_type="meeting",
        resource_id=meeting.id,
        details={"meeting_title": meeting.title, "room_id": meeting.room_id}
    )
    
    # Send notifications
    recipients = [current_user.email] + [invitee.email for invitee in meeting.invitees]
    background_tasks.add_task(
        send_meeting_notification,
        meeting,
        NotificationType.MEETING_CREATED,
        recipients
    )
    
    return meeting

@api_router.put("/meetings/{meeting_id}", response_model=Meeting)
async def update_meeting(
    meeting_id: str,
    meeting_data: MeetingUpdate,
    current_user: User = Depends(get_current_user),
    background_tasks: BackgroundTasks = BackgroundTasks()
):
    # Find existing meeting
    existing_meeting = await db.bookings.find_one({"id": meeting_id})
    if not existing_meeting:
        raise HTTPException(status_code=404, detail="Meeting not found")
    
    # Check permissions
    if current_user.role != UserRole.ADMIN and existing_meeting["organizer_id"] != current_user.id:
        raise HTTPException(status_code=403, detail="Permission denied")
    
    # Check for conflicts if room or time is being changed
    update_data = {k: v for k, v in meeting_data.dict().items() if v is not None}
    
    if "room_id" in update_data or "start_time" in update_data or "end_time" in update_data:
        room_id = update_data.get("room_id", existing_meeting["room_id"])
        start_time = update_data.get("start_time", existing_meeting["start_time"])
        end_time = update_data.get("end_time", existing_meeting["end_time"])
        
        conflicts = await db.bookings.find({
            "room_id": room_id,
            "status": MeetingStatus.CONFIRMED,
            "id": {"$ne": meeting_id},
            "$or": [
                {
                    "start_time": {"$lt": end_time},
                    "end_time": {"$gt": start_time}
                }
            ]
        }).to_list(1000)
        
        if conflicts:
            raise HTTPException(status_code=400, detail="Room is already booked for this time period")
    
    update_data["updated_at"] = datetime.utcnow()
    
    # Check if this is a reschedule
    is_rescheduled = "start_time" in update_data or "end_time" in update_data or "room_id" in update_data
    
    await db.bookings.update_one({"id": meeting_id}, {"$set": update_data})
    updated_meeting = await db.bookings.find_one({"id": meeting_id})
    meeting_obj = Meeting(**updated_meeting)
    
    # Log audit action
    background_tasks.add_task(
        log_audit_action,
        action=AuditAction.MEETING_UPDATED,
        user_id=current_user.id,
        user_email=current_user.email,
        resource_type="meeting",
        resource_id=meeting_id,
        details={"updated_fields": list(update_data.keys()), "rescheduled": is_rescheduled}
    )
    
    # Send notifications
    if is_rescheduled:
        recipients = [current_user.email] + [invitee.email for invitee in meeting_obj.invitees]
        background_tasks.add_task(
            send_meeting_notification,
            meeting_obj,
            NotificationType.MEETING_RESCHEDULED,
            recipients
        )
    
    return meeting_obj

@api_router.delete("/meetings/{meeting_id}")
async def cancel_meeting(
    meeting_id: str,
    current_user: User = Depends(get_current_user),
    background_tasks: BackgroundTasks = BackgroundTasks()
):
    existing_meeting = await db.bookings.find_one({"id": meeting_id})
    if not existing_meeting:
        raise HTTPException(status_code=404, detail="Meeting not found")
    
    # Check permissions
    if current_user.role != UserRole.ADMIN and existing_meeting["organizer_id"] != current_user.id:
        raise HTTPException(status_code=403, detail="Permission denied")
    
    await db.bookings.update_one(
        {"id": meeting_id},
        {"$set": {"status": MeetingStatus.CANCELLED, "updated_at": datetime.utcnow()}}
    )
    
    # Get updated meeting for notifications
    updated_meeting = await db.bookings.find_one({"id": meeting_id})
    meeting_obj = Meeting(**updated_meeting)
    
    # Log audit action
    background_tasks.add_task(
        log_audit_action,
        action=AuditAction.MEETING_DELETED,
        user_id=current_user.id,
        user_email=current_user.email,
        resource_type="meeting",
        resource_id=meeting_id,
        details={"meeting_title": meeting_obj.title}
    )
    
    # Send cancellation notifications
    recipients = [current_user.email] + [invitee.email for invitee in meeting_obj.invitees]
    background_tasks.add_task(
        send_meeting_notification,
        meeting_obj,
        NotificationType.MEETING_CANCELLED,
        recipients
    )
    
    return {"message": "Meeting cancelled successfully"}

# Enhanced Room Availability Routes
@api_router.get("/rooms/{room_id}/availability-detailed", response_model=RoomAvailabilityResponse)
async def get_detailed_room_availability(
    room_id: str,
    date: str,
    duration_hours: int = 1,
    current_user: User = Depends(get_current_user)
):
    """Get detailed room availability with time slots and alternatives"""
    try:
        target_date = datetime.strptime(date, '%Y-%m-%d').date()
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid date format. Use YYYY-MM-DD")
    
    # Get room and location info
    room = await db.rooms.find_one({"id": room_id})
    if not room:
        raise HTTPException(status_code=404, detail="Room not found")
    
    location = await db.locations.find_one({"id": room["location_id"]})
    location_name = location["name"] if location else "Unknown Location"
    
    # Get bookings for the day
    start_of_day = datetime.combine(target_date, datetime.min.time())
    end_of_day = datetime.combine(target_date, datetime.max.time())
    
    bookings = await db.bookings.find({
        "room_id": room_id,
        "status": MeetingStatus.CONFIRMED,
        "start_time": {"$lt": end_of_day},
        "end_time": {"$gt": start_of_day}
    }).to_list(100)
    
    # Generate hourly slots from 8 AM to 8 PM
    slots = []
    current_time = datetime.combine(target_date, datetime.min.time().replace(hour=8))
    end_time = datetime.combine(target_date, datetime.min.time().replace(hour=20))
    
    while current_time < end_time:
        slot_end = current_time + timedelta(hours=1)
        
        # Check if slot conflicts with any booking
        conflicting_booking = None
        for booking in bookings:
            if (booking["start_time"] < slot_end and booking["end_time"] > current_time):
                conflicting_booking = booking
                break
        
        slot = RoomAvailabilitySlot(
            start_time=current_time,
            end_time=slot_end,
            is_available=conflicting_booking is None,
            meeting_title=conflicting_booking["title"] if conflicting_booking else None,
            organizer=conflicting_booking["organizer_name"] if conflicting_booking else None
        )
        slots.append(slot)
        current_time = slot_end
    
    # Find alternative times if requested duration is not available
    alternative_times = await find_alternative_time_slots(
        room_id, target_date, duration_hours, bookings
    )
    
    return RoomAvailabilityResponse(
        room_id=room_id,
        room_name=room["name"],
        location_name=location_name,
        date=date,
        slots=slots,
        alternative_times=alternative_times
    )

async def find_alternative_time_slots(
    room_id: str, 
    target_date: datetime.date, 
    duration_hours: int,
    existing_bookings: List[Dict]
) -> List[AlternativeTimeSlot]:
    """Find alternative time slots for the same room or other rooms"""
    alternatives = []
    
    # Get room and location info
    room = await db.rooms.find_one({"id": room_id})
    location = await db.locations.find_one({"id": room["location_id"]})
    
    # Check next 7 days
    for days_ahead in range(1, 8):
        check_date = target_date + timedelta(days=days_ahead)
        start_of_day = datetime.combine(check_date, datetime.min.time().replace(hour=8))
        end_of_day = datetime.combine(check_date, datetime.min.time().replace(hour=20))
        
        # Get bookings for this day
        day_bookings = await db.bookings.find({
            "room_id": room_id,
            "status": MeetingStatus.CONFIRMED,
            "start_time": {"$lt": end_of_day},
            "end_time": {"$gt": start_of_day}
        }).to_list(100)
        
        # Find available slots
        current_time = start_of_day
        while current_time + timedelta(hours=duration_hours) <= end_of_day:
            slot_end = current_time + timedelta(hours=duration_hours)
            
            # Check if this time slot is free
            is_free = True
            for booking in day_bookings:
                if (booking["start_time"] < slot_end and booking["end_time"] > current_time):
                    is_free = False
                    break
            
            if is_free:
                alternatives.append(AlternativeTimeSlot(
                    room_id=room_id,
                    room_name=room["name"],
                    location_name=location["name"] if location else "Unknown",
                    start_time=current_time,
                    end_time=slot_end,
                    duration_hours=duration_hours
                ))
                
                # Limit to 5 alternatives per room
                if len(alternatives) >= 5:
                    break
            
            current_time += timedelta(hours=1)
        
        if len(alternatives) >= 5:
            break
    
    # Also check other rooms in the same location
    if len(alternatives) < 5:
        other_rooms = await db.rooms.find({
            "location_id": room["location_id"],
            "id": {"$ne": room_id},
            "is_active": True
        }).to_list(10)
        
        for other_room in other_rooms:
            # Check availability in the original date for other rooms
            start_of_day = datetime.combine(target_date, datetime.min.time().replace(hour=8))
            end_of_day = datetime.combine(target_date, datetime.min.time().replace(hour=20))
            
            room_bookings = await db.bookings.find({
                "room_id": other_room["id"],
                "status": MeetingStatus.CONFIRMED,
                "start_time": {"$lt": end_of_day},
                "end_time": {"$gt": start_of_day}
            }).to_list(100)
            
            current_time = start_of_day
            while current_time + timedelta(hours=duration_hours) <= end_of_day:
                slot_end = current_time + timedelta(hours=duration_hours)
                
                is_free = True
                for booking in room_bookings:
                    if (booking["start_time"] < slot_end and booking["end_time"] > current_time):
                        is_free = False
                        break
                
                if is_free:
                    alternatives.append(AlternativeTimeSlot(
                        room_id=other_room["id"],
                        room_name=other_room["name"],
                        location_name=location["name"] if location else "Unknown",
                        start_time=current_time,
                        end_time=slot_end,
                        duration_hours=duration_hours
                    ))
                    break  # One slot per room
                
                current_time += timedelta(hours=1)
            
            if len(alternatives) >= 10:
                break
    
    return alternatives

@api_router.get("/calendar/monthly/{year}/{month}")
async def get_monthly_calendar(
    year: int,
    month: int,
    location_id: Optional[str] = None,
    room_id: Optional[str] = None,
    current_user: User = Depends(get_current_user)
):
    """Get monthly calendar view with all bookings"""
    # Validate month and year
    if month < 1 or month > 12:
        raise HTTPException(status_code=400, detail="Invalid month")
    
    # Get start and end of month
    start_date = datetime(year, month, 1)
    if month == 12:
        end_date = datetime(year + 1, 1, 1) - timedelta(days=1)
    else:
        end_date = datetime(year, month + 1, 1) - timedelta(days=1)
    
    # Build query
    query = {
        "start_time": {"$lte": end_date},
        "end_time": {"$gte": start_date},
        "status": MeetingStatus.CONFIRMED
    }
    
    if room_id:
        query["room_id"] = room_id
    elif location_id:
        # Get all rooms in the location
        location_rooms = await db.rooms.find({"location_id": location_id}).to_list(100)
        room_ids = [room["id"] for room in location_rooms]
        query["room_id"] = {"$in": room_ids}
    
    # Non-admin users can only see their own meetings
    if current_user.role != UserRole.ADMIN:
        query["$or"] = [
            {"organizer_id": current_user.id},
            {"user_id": current_user.id}  # Backward compatibility
        ]
    
    # Get meetings
    meetings = await db.bookings.find(query).to_list(1000)
    
    # Enrich with room and location data
    calendar_events = []
    for meeting in meetings:
        try:
            converted_meeting = await convert_booking_to_meeting(meeting)
            room = await db.rooms.find_one({"id": meeting["room_id"]})
            location = await db.locations.find_one({"id": room["location_id"]}) if room else None
            
            calendar_events.append({
                "id": meeting["id"],
                "title": meeting["title"],
                "organizer": meeting.get("organizer_name", "Unknown"),
                "start_time": meeting["start_time"].isoformat(),
                "end_time": meeting["end_time"].isoformat(),
                "room_name": room["name"] if room else "Unknown Room",
                "location_name": location["name"] if location else "Unknown Location",
                "status": meeting["status"],
                "description": meeting.get("description", ""),
                "notes": meeting.get("notes", ""),
                "invitees_count": len(meeting.get("invitees", [])),
                "has_catering": len(meeting.get("catering_requests", [])) > 0,
                "has_equipment": len(meeting.get("equipment_requests", [])) > 0
            })
        except Exception as e:
            logger.error(f"Error processing meeting {meeting.get('id', 'unknown')}: {str(e)}")
            continue
    
    return {
        "year": year,
        "month": month,
        "events": calendar_events,
        "month_name": start_date.strftime("%B"),
        "total_events": len(calendar_events)
    }

# Enhanced Meeting Management Routes
@api_router.get("/meetings/user/{user_id}", response_model=List[Meeting])
async def get_user_meetings(
    user_id: str,
    status: Optional[MeetingStatus] = None,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    current_user: User = Depends(get_current_user)
):
    """Get all meetings for a specific user with filtering options"""
    # Users can only access their own meetings unless they're admin
    if current_user.role != UserRole.ADMIN and user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Permission denied")
    
    query = {
        "$or": [
            {"organizer_id": user_id},
            {"user_id": user_id}  # Backward compatibility
        ]
    }
    
    if status:
        query["status"] = status
    
    if start_date and end_date:
        query["start_time"] = {
            "$gte": datetime.fromisoformat(start_date),
            "$lte": datetime.fromisoformat(end_date)
        }
    
    meetings = await db.bookings.find(query).sort("start_time", -1).to_list(1000)
    
    result_meetings = []
    for meeting in meetings:
        try:
            converted_meeting = await convert_booking_to_meeting(meeting)
            # Enrich with room and location data
            room = await db.rooms.find_one({"id": meeting["room_id"]})
            if room:
                location = await db.locations.find_one({"id": room["location_id"]})
                meeting["room_name"] = room["name"]
                meeting["location_name"] = location["name"] if location else "Unknown"
            result_meetings.append(converted_meeting)
        except Exception as e:
            logger.error(f"Error processing meeting {meeting.get('id', 'unknown')}: {str(e)}")
            continue
    
    return result_meetings

@api_router.get("/meetings/calendar/all")
async def get_all_calendar_meetings(
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    location_id: Optional[str] = None,
    room_id: Optional[str] = None,
    include_cancelled: bool = False,
    current_user: User = Depends(get_current_user)
):
    """Get all meetings for calendar display with enhanced filtering"""
    query = {}
    
    # Non-admin users can only see their own meetings
    if current_user.role != UserRole.ADMIN:
        query["$or"] = [
            {"organizer_id": current_user.id},
            {"user_id": current_user.id}  # Backward compatibility
        ]
    
    # Status filter
    if include_cancelled:
        query["status"] = {"$in": [MeetingStatus.CONFIRMED, MeetingStatus.CANCELLED]}
    else:
        query["status"] = MeetingStatus.CONFIRMED
    
    # Date range filter
    if start_date and end_date:
        query["start_time"] = {
            "$gte": datetime.fromisoformat(start_date),
            "$lte": datetime.fromisoformat(end_date)
        }
    
    # Room/Location filter
    if room_id:
        query["room_id"] = room_id
    elif location_id:
        # Get all rooms in the location
        location_rooms = await db.rooms.find({"location_id": location_id}).to_list(100)
        room_ids = [room["id"] for room in location_rooms]
        query["room_id"] = {"$in": room_ids}
    
    meetings = await db.bookings.find(query).sort("start_time", 1).to_list(2000)
    
    # Enrich with room and location data
    calendar_events = []
    for meeting in meetings:
        try:
            converted_meeting = await convert_booking_to_meeting(meeting)
            room = await db.rooms.find_one({"id": meeting["room_id"]})
            location = await db.locations.find_one({"id": room["location_id"]}) if room else None
            
            calendar_events.append({
                "id": meeting["id"],
                "title": meeting["title"],
                "organizer": meeting.get("organizer_name", "Unknown"),
                "start_time": meeting["start_time"].isoformat(),
                "end_time": meeting["end_time"].isoformat(),
                "room_id": meeting["room_id"],
                "room_name": room["name"] if room else "Unknown Room",
                "location_id": room["location_id"] if room else None,
                "location_name": location["name"] if location else "Unknown Location",
                "status": meeting["status"],
                "description": meeting.get("description", ""),
                "notes": meeting.get("notes", ""),
                "invitees_count": len(meeting.get("invitees", [])),
                "has_catering": len(meeting.get("catering_requests", [])) > 0,
                "has_equipment": len(meeting.get("equipment_requests", [])) > 0,
                "custom_field_values": meeting.get("custom_field_values", {})
            })
        except Exception as e:
            logger.error(f"Error processing meeting {meeting.get('id', 'unknown')}: {str(e)}")
            continue
    
    return {
        "events": calendar_events,
        "total_events": len(calendar_events)
    }

@api_router.patch("/meetings/{meeting_id}/status")
async def update_meeting_status(
    meeting_id: str,
    status: MeetingStatus,
    reason: Optional[str] = None,
    current_user: User = Depends(get_current_user),
    background_tasks: BackgroundTasks = BackgroundTasks()
):
    """Update meeting status (confirm, cancel, reschedule)"""
    meeting = await db.bookings.find_one({"id": meeting_id})
    if not meeting:
        raise HTTPException(status_code=404, detail="Meeting not found")
    
    # Check permissions
    if (current_user.role != UserRole.ADMIN and 
        meeting.get("organizer_id") != current_user.id and 
        meeting.get("user_id") != current_user.id):
        raise HTTPException(status_code=403, detail="Permission denied")
    
    # Update status
    await db.bookings.update_one(
        {"id": meeting_id},
        {"$set": {"status": status, "updated_at": datetime.utcnow()}}
    )
    
    # Log audit action
    background_tasks.add_task(
        log_audit_action,
        action=AuditAction.MEETING_UPDATED,
        user_id=current_user.id,
        user_email=current_user.email,
        resource_type="meeting",
        resource_id=meeting_id,
        details={"action": f"status_changed_to_{status}", "reason": reason}
    )
    
    # Send notifications based on status change
    updated_meeting = await db.bookings.find_one({"id": meeting_id})
    meeting_obj = Meeting(**updated_meeting)
    recipients = [meeting_obj.organizer_name] + [invitee.email for invitee in meeting_obj.invitees]
    
    notification_type = None
    if status == MeetingStatus.CANCELLED:
        notification_type = NotificationType.MEETING_CANCELLED
    elif status == MeetingStatus.RESCHEDULED:
        notification_type = NotificationType.MEETING_RESCHEDULED
    
    if notification_type:
        background_tasks.add_task(
            send_meeting_notification,
            meeting_obj,
            notification_type,
            recipients,
            {"reason": reason} if reason else None
        )
    
    return {"message": f"Meeting status updated to {status}"}

@api_router.get("/time-slots/available")
async def get_available_time_slots(
    date: str,
    room_id: Optional[str] = None,
    location_id: Optional[str] = None,
    duration_minutes: int = 60,
    start_hour: int = 8,
    end_hour: int = 18,
    current_user: User = Depends(get_current_user)
):
    """Get available time slots for booking with customizable parameters"""
    try:
        target_date = datetime.strptime(date, '%Y-%m-%d').date()
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid date format. Use YYYY-MM-DD")
    
    # Get rooms to check
    rooms_to_check = []
    if room_id:
        room = await db.rooms.find_one({"id": room_id, "is_active": True})
        if room:
            rooms_to_check.append(room)
    elif location_id:
        rooms_to_check = await db.rooms.find({"location_id": location_id, "is_active": True}).to_list(100)
    else:
        rooms_to_check = await db.rooms.find({"is_active": True}).to_list(100)
    
    available_slots = []
    
    for room in rooms_to_check:
        # Get bookings for this room on this date
        start_of_day = datetime.combine(target_date, datetime.min.time().replace(hour=start_hour))
        end_of_day = datetime.combine(target_date, datetime.min.time().replace(hour=end_hour))
        
        bookings = await db.bookings.find({
            "room_id": room["id"],
            "status": MeetingStatus.CONFIRMED,
            "start_time": {"$lt": end_of_day},
            "end_time": {"$gt": start_of_day}
        }).to_list(100)
        
        # Check each time slot
        current_time = start_of_day
        while current_time + timedelta(minutes=duration_minutes) <= end_of_day:
            slot_end = current_time + timedelta(minutes=duration_minutes)
            
            # Check if this slot conflicts with any booking
            is_available = True
            for booking in bookings:
                if (booking["start_time"] < slot_end and booking["end_time"] > current_time):
                    is_available = False
                    break
            
            if is_available:
                # Get location info
                location = await db.locations.find_one({"id": room["location_id"]})
                
                available_slots.append({
                    "room_id": room["id"],
                    "room_name": room["name"],
                    "location_id": room["location_id"],
                    "location_name": location["name"] if location else "Unknown",
                    "start_time": current_time.isoformat(),
                    "end_time": slot_end.isoformat(),
                    "duration_minutes": duration_minutes,
                    "capacity": room["capacity"]
                })
            
            current_time += timedelta(minutes=30)  # Check every 30 minutes
    
    return {
        "date": date,
        "available_slots": available_slots,
        "total_slots": len(available_slots)
    }

# Notification Management Routes
@api_router.get("/notification-templates", response_model=List[NotificationTemplate])
async def get_notification_templates(current_user: User = Depends(get_admin_user)):
    templates = await db.notification_templates.find().to_list(1000)
    return [NotificationTemplate(**template) for template in templates]

@api_router.put("/notification-templates/{template_id}", response_model=NotificationTemplate)
async def update_notification_template(
    template_id: str,
    template_data: NotificationTemplateCreate,
    current_user: User = Depends(get_admin_user)
):
    update_data = template_data.dict()
    result = await db.notification_templates.update_one({"id": template_id}, {"$set": update_data})
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Template not found")
    
    updated_template = await db.notification_templates.find_one({"id": template_id})
    return NotificationTemplate(**updated_template)

@api_router.post("/notifications/send-custom")
async def send_custom_notification(
    notification: CustomNotification,
    current_user: User = Depends(get_admin_user),
    background_tasks: BackgroundTasks = BackgroundTasks()
):
    """Send custom notification to specified recipients"""
    for recipient in notification.recipients:
        background_tasks.add_task(
            send_email,
            recipient,
            notification.subject,
            notification.body
        )
    
    # Log audit action
    background_tasks.add_task(
        log_audit_action,
        action=AuditAction.USER_UPDATED,  # Using generic action for custom notifications
        user_id=current_user.id,
        user_email=current_user.email,
        resource_type="notification",
        details={
            "action": "custom_notification_sent",
            "recipients": notification.recipients,
            "subject": notification.subject
        }
    )
    
    return {"message": f"Notification sent to {len(notification.recipients)} recipients"}

# Audit Log Routes
@api_router.get("/audit-logs")
async def get_audit_logs(
    page: int = 1,
    limit: int = 50,
    action: Optional[AuditAction] = None,
    user_id: Optional[str] = None,
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    current_user: User = Depends(get_admin_user)
):
    skip = (page - 1) * limit
    query = {}
    
    if action:
        query["action"] = action
    if user_id:
        query["user_id"] = user_id
    if start_date and end_date:
        query["timestamp"] = {
            "$gte": datetime.fromisoformat(start_date),
            "$lte": datetime.fromisoformat(end_date)
        }
    
    logs = await db.audit_logs.find(query).sort("timestamp", -1).skip(skip).limit(limit).to_list(limit)
    total = await db.audit_logs.count_documents(query)
    
    return {
        "logs": [AuditLog(**log) for log in logs],
        "total": total,
        "page": page,
        "pages": (total + limit - 1) // limit
    }

# Dashboard Routes (enhanced)
@api_router.get("/dashboard/stats")
async def get_dashboard_stats(current_user: User = Depends(get_current_user)):
    # Basic stats
    total_locations = await db.locations.count_documents({"is_active": True})
    total_rooms = await db.rooms.count_documents({"is_active": True})
    
    # Meeting stats based on user role
    if current_user.role == UserRole.ADMIN:
        total_meetings = await db.bookings.count_documents({})
        total_users = await db.users.count_documents({"is_active": True})
        pending_meetings = await db.bookings.count_documents({"status": MeetingStatus.CONFIRMED})
    else:
        # Handle both old and new format for user meetings
        total_meetings = await db.bookings.count_documents({
            "$or": [
                {"organizer_id": current_user.id},
                {"user_id": current_user.id}  # Backward compatibility
            ]
        })
        total_users = None
        pending_meetings = await db.bookings.count_documents({
            "$or": [
                {"organizer_id": current_user.id},
                {"user_id": current_user.id}  # Backward compatibility
            ],
            "status": MeetingStatus.CONFIRMED
        })
    
    # Active meetings (currently happening)
    active_meetings = await db.bookings.count_documents({
        "start_time": {"$lte": datetime.utcnow()},
        "end_time": {"$gte": datetime.utcnow()},
        "status": MeetingStatus.CONFIRMED
    })
    
    # Upcoming meetings today
    today_start = datetime.utcnow().replace(hour=0, minute=0, second=0, microsecond=0)
    today_end = today_start + timedelta(days=1)
    
    query = {
        "start_time": {"$gte": today_start, "$lt": today_end},
        "status": MeetingStatus.CONFIRMED
    }
    if current_user.role != UserRole.ADMIN:
        query["$or"] = [
            {"organizer_id": current_user.id},
            {"user_id": current_user.id}  # Backward compatibility
        ]
    
    todays_meetings = await db.bookings.count_documents(query)
    
    return {
        "total_locations": total_locations,
        "total_rooms": total_rooms,
        "total_meetings": total_meetings,
        "active_meetings": active_meetings,
        "todays_meetings": todays_meetings,
        "pending_meetings": pending_meetings,
        "total_users": total_users
    }

@api_router.get("/dashboard/recent-meetings")
async def get_recent_meetings(
    limit: int = 10,
    current_user: User = Depends(get_current_user)
):
    query = {}
    if current_user.role != UserRole.ADMIN:
        query["$or"] = [
            {"organizer_id": current_user.id},
            {"user_id": current_user.id}  # For backward compatibility
        ]
    
    meetings = await db.bookings.find(query).sort("created_at", -1).limit(limit).to_list(limit)
    
    # Enrich with room and location data and handle migration
    result_meetings = []
    for meeting in meetings:
        try:
            # Convert to new format
            converted_meeting = await convert_booking_to_meeting(meeting)
            
            # Enrich with room and location data
            room = await db.rooms.find_one({"id": meeting["room_id"]})
            if room:
                location = await db.locations.find_one({"id": room["location_id"]})
                meeting["room_name"] = room["name"]
                meeting["location_name"] = location["name"] if location else "Unknown"
            
            result_meetings.append(converted_meeting)
        except Exception as e:
            logger.error(f"Error processing meeting {meeting.get('id', 'unknown')}: {str(e)}")
            continue
    
    return result_meetings

# Background task for meeting reminders
async def send_meeting_reminders():
    """Send reminders for upcoming meetings"""
    # Send reminders 1 hour before meeting
    reminder_time = datetime.utcnow() + timedelta(hours=1)
    
    # Find meetings starting in approximately 1 hour
    meetings = await db.bookings.find({
        "start_time": {
            "$gte": reminder_time - timedelta(minutes=5),
            "$lte": reminder_time + timedelta(minutes=5)
        },
        "status": MeetingStatus.CONFIRMED
    }).to_list(1000)
    
    for meeting_data in meetings:
        meeting = Meeting(**meeting_data)
        recipients = [meeting.organizer_name] + [invitee.email for invitee in meeting.invitees]
        await send_meeting_notification(
            meeting,
            NotificationType.MEETING_REMINDER,
            recipients
        )

# Root route
@api_router.get("/")
async def root():
    return {"message": "Conference Room Booking System API v2.0", "status": "running"}

@app.get("/")
async def app_root():
    return {"message": "Conference Room Booking System v2.0", "docs": "/docs"}

# Include the router in the main app
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

@app.on_event("startup")
async def startup_event():
    await initialize_default_data()
    logger.info("Enhanced Conference Room Booking System v2.0 started successfully")

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
