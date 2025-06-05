from fastapi import FastAPI, APIRouter, HTTPException, Depends, status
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
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
import smtplib
import secrets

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

# Create the main app without a prefix
app = FastAPI(title="Conference Room Booking System", version="1.0.0")

# Create a router with the /api prefix
api_router = APIRouter(prefix="/api")

# Security
security = HTTPBearer()

# Pydantic Models
class UserRole(str):
    ADMIN = "admin"
    USER = "user"

class User(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    email: EmailStr
    full_name: str
    role: str = UserRole.USER
    is_active: bool = True
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)

class UserCreate(BaseModel):
    email: EmailStr
    password: str = Field(min_length=6)
    full_name: str
    role: str = UserRole.USER

class UserLogin(BaseModel):
    email: EmailStr
    password: str

class UserUpdate(BaseModel):
    full_name: Optional[str] = None
    role: Optional[str] = None
    is_active: Optional[bool] = None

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
    created_at: datetime = Field(default_factory=datetime.utcnow)

class LocationCreate(BaseModel):
    name: str
    address: str
    description: Optional[str] = None

class Room(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    location_id: str
    capacity: int
    description: Optional[str] = None
    features: List[str] = []
    is_available: bool = True
    created_at: datetime = Field(default_factory=datetime.utcnow)

class RoomCreate(BaseModel):
    name: str
    location_id: str
    capacity: int
    description: Optional[str] = None
    features: List[str] = []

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

class CateringItem(BaseModel):
    item_type: str  # coffee_break, lunch, supper
    quantity: int
    notes: Optional[str] = None

class EquipmentRequest(BaseModel):
    equipment_id: str
    quantity: int

class Booking(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: str
    room_id: str
    title: str
    description: Optional[str] = None
    start_time: datetime
    end_time: datetime
    catering_requests: List[CateringItem] = []
    equipment_requests: List[EquipmentRequest] = []
    status: str = "confirmed"  # confirmed, cancelled, pending
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)

class BookingCreate(BaseModel):
    room_id: str
    title: str
    description: Optional[str] = None
    start_time: datetime
    end_time: datetime
    catering_requests: List[CateringItem] = []
    equipment_requests: List[EquipmentRequest] = []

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

async def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(security)):
    try:
        payload = jwt.decode(credentials.credentials, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        user_id: str = payload.get("sub")
        if user_id is None:
            raise HTTPException(status_code=401, detail="Invalid authentication credentials")
        
        user = await db.users.find_one({"id": user_id})
        if user is None:
            raise HTTPException(status_code=401, detail="User not found")
        
        return User(**user)
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expired")
    except jwt.JWTError:
        raise HTTPException(status_code=401, detail="Invalid token")

async def get_admin_user(current_user: User = Depends(get_current_user)):
    if current_user.role != UserRole.ADMIN:
        raise HTTPException(status_code=403, detail="Admin access required")
    return current_user

# Initialize default data
async def initialize_default_data():
    # Create default admin user
    admin_exists = await db.users.find_one({"email": "admin@company.com"})
    if not admin_exists:
        admin_user = UserCreate(
            email="admin@company.com",
            password="admin123",
            full_name="System Administrator",
            role=UserRole.ADMIN
        )
        hashed_password = hash_password(admin_user.password)
        user_dict = admin_user.dict()
        user_dict['password'] = hashed_password
        user_obj = User(**{k: v for k, v in user_dict.items() if k != 'password'})
        user_dict.update(user_obj.dict())
        await db.users.insert_one(user_dict)
    
    # Create default locations
    locations_data = [
        {"name": "Maxfield Office", "address": "Maxfield Avenue, Kingston", "description": "Main office location"},
        {"name": "New Kingston Office Board Room", "address": "New Kingston, Kingston", "description": "Executive board room"}
    ]
    
    for loc_data in locations_data:
        existing = await db.locations.find_one({"name": loc_data["name"]})
        if not existing:
            location = Location(**loc_data)
            await db.locations.insert_one(location.dict())
            
            # Add default rooms for each location
            room = Room(
                name=f"{loc_data['name']} - Conference Room",
                location_id=location.id,
                capacity=12,
                description="Main conference room",
                features=["Projector", "Whiteboard", "Video Conferencing"]
            )
            await db.rooms.insert_one(room.dict())
            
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

# Authentication Routes
@api_router.post("/auth/register", response_model=dict)
async def register(user_data: UserCreate):
    # Check if user already exists
    existing_user = await db.users.find_one({"email": user_data.email})
    if existing_user:
        raise HTTPException(status_code=400, detail="Email already registered")
    
    # Hash password and create user
    hashed_password = hash_password(user_data.password)
    user_dict = user_data.dict()
    user_dict['password'] = hashed_password
    user_obj = User(**{k: v for k, v in user_dict.items() if k != 'password'})
    user_dict.update(user_obj.dict())
    
    await db.users.insert_one(user_dict)
    
    # Create access token
    access_token = create_access_token(data={"sub": user_obj.id})
    
    return {
        "access_token": access_token,
        "token_type": "bearer",
        "user": user_obj
    }

@api_router.post("/auth/login", response_model=dict)
async def login(user_data: UserLogin):
    # Find user
    user = await db.users.find_one({"email": user_data.email})
    if not user or not verify_password(user_data.password, user['password']):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    
    if not user.get('is_active', True):
        raise HTTPException(status_code=401, detail="Account is inactive")
    
    # Create access token
    access_token = create_access_token(data={"sub": user['id']})
    user_obj = User(**user)
    
    return {
        "access_token": access_token,
        "token_type": "bearer",
        "user": user_obj
    }

@api_router.get("/auth/me", response_model=User)
async def get_current_user_info(current_user: User = Depends(get_current_user)):
    return current_user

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
    
    # In a real application, you would send an email here
    # For local network, we'll just return the token (for testing)
    return {"message": "Reset token generated", "token": reset_token}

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

# User Management Routes
@api_router.get("/users", response_model=List[User])
async def get_users(current_user: User = Depends(get_admin_user)):
    users = await db.users.find().to_list(1000)
    return [User(**user) for user in users]

@api_router.put("/users/{user_id}", response_model=User)
async def update_user(user_id: str, user_update: UserUpdate, current_user: User = Depends(get_admin_user)):
    update_data = {k: v for k, v in user_update.dict().items() if v is not None}
    update_data["updated_at"] = datetime.utcnow()
    
    result = await db.users.update_one({"id": user_id}, {"$set": update_data})
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="User not found")
    
    updated_user = await db.users.find_one({"id": user_id})
    return User(**updated_user)

@api_router.delete("/users/{user_id}")
async def delete_user(user_id: str, current_user: User = Depends(get_admin_user)):
    result = await db.users.delete_one({"id": user_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="User not found")
    return {"message": "User deleted successfully"}

# Location Management Routes
@api_router.get("/locations", response_model=List[Location])
async def get_locations(current_user: User = Depends(get_current_user)):
    locations = await db.locations.find().to_list(1000)
    return [Location(**location) for location in locations]

@api_router.post("/locations", response_model=Location)
async def create_location(location_data: LocationCreate, current_user: User = Depends(get_admin_user)):
    location = Location(**location_data.dict())
    await db.locations.insert_one(location.dict())
    return location

@api_router.put("/locations/{location_id}", response_model=Location)
async def update_location(location_id: str, location_data: LocationCreate, current_user: User = Depends(get_admin_user)):
    update_data = location_data.dict()
    update_data["updated_at"] = datetime.utcnow()
    
    result = await db.locations.update_one({"id": location_id}, {"$set": update_data})
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Location not found")
    
    updated_location = await db.locations.find_one({"id": location_id})
    return Location(**updated_location)

@api_router.delete("/locations/{location_id}")
async def delete_location(location_id: str, current_user: User = Depends(get_admin_user)):
    result = await db.locations.delete_one({"id": location_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Location not found")
    return {"message": "Location deleted successfully"}

# Room Management Routes
@api_router.get("/rooms", response_model=List[Room])
async def get_rooms(location_id: Optional[str] = None, current_user: User = Depends(get_current_user)):
    query = {"location_id": location_id} if location_id else {}
    rooms = await db.rooms.find(query).to_list(1000)
    return [Room(**room) for room in rooms]

@api_router.post("/rooms", response_model=Room)
async def create_room(room_data: RoomCreate, current_user: User = Depends(get_admin_user)):
    room = Room(**room_data.dict())
    await db.rooms.insert_one(room.dict())
    return room

# Equipment Management Routes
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

# Booking Management Routes
@api_router.get("/bookings", response_model=List[Booking])
async def get_bookings(
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    room_id: Optional[str] = None,
    current_user: User = Depends(get_current_user)
):
    query = {}
    if current_user.role != UserRole.ADMIN:
        query["user_id"] = current_user.id
    
    if room_id:
        query["room_id"] = room_id
    
    if start_date and end_date:
        query["start_time"] = {
            "$gte": datetime.fromisoformat(start_date),
            "$lte": datetime.fromisoformat(end_date)
        }
    
    bookings = await db.bookings.find(query).to_list(1000)
    return [Booking(**booking) for booking in bookings]

@api_router.post("/bookings", response_model=Booking)
async def create_booking(booking_data: BookingCreate, current_user: User = Depends(get_current_user)):
    # Check for conflicts
    conflicts = await db.bookings.find({
        "room_id": booking_data.room_id,
        "status": "confirmed",
        "$or": [
            {
                "start_time": {"$lt": booking_data.end_time},
                "end_time": {"$gt": booking_data.start_time}
            }
        ]
    }).to_list(1000)
    
    if conflicts:
        raise HTTPException(status_code=400, detail="Room is already booked for this time period")
    
    booking = Booking(**booking_data.dict(), user_id=current_user.id)
    await db.bookings.insert_one(booking.dict())
    return booking

@api_router.put("/bookings/{booking_id}", response_model=Booking)
async def update_booking(booking_id: str, booking_data: BookingCreate, current_user: User = Depends(get_current_user)):
    # Find existing booking
    existing_booking = await db.bookings.find_one({"id": booking_id})
    if not existing_booking:
        raise HTTPException(status_code=404, detail="Booking not found")
    
    # Check permissions
    if current_user.role != UserRole.ADMIN and existing_booking["user_id"] != current_user.id:
        raise HTTPException(status_code=403, detail="Permission denied")
    
    # Check for conflicts (excluding current booking)
    conflicts = await db.bookings.find({
        "room_id": booking_data.room_id,
        "status": "confirmed",
        "id": {"$ne": booking_id},
        "$or": [
            {
                "start_time": {"$lt": booking_data.end_time},
                "end_time": {"$gt": booking_data.start_time}
            }
        ]
    }).to_list(1000)
    
    if conflicts:
        raise HTTPException(status_code=400, detail="Room is already booked for this time period")
    
    update_data = booking_data.dict()
    update_data["updated_at"] = datetime.utcnow()
    
    await db.bookings.update_one({"id": booking_id}, {"$set": update_data})
    updated_booking = await db.bookings.find_one({"id": booking_id})
    return Booking(**updated_booking)

@api_router.delete("/bookings/{booking_id}")
async def cancel_booking(booking_id: str, current_user: User = Depends(get_current_user)):
    existing_booking = await db.bookings.find_one({"id": booking_id})
    if not existing_booking:
        raise HTTPException(status_code=404, detail="Booking not found")
    
    # Check permissions
    if current_user.role != UserRole.ADMIN and existing_booking["user_id"] != current_user.id:
        raise HTTPException(status_code=403, detail="Permission denied")
    
    await db.bookings.update_one(
        {"id": booking_id},
        {"$set": {"status": "cancelled", "updated_at": datetime.utcnow()}}
    )
    return {"message": "Booking cancelled successfully"}

# Dashboard Routes
@api_router.get("/dashboard/stats")
async def get_dashboard_stats(current_user: User = Depends(get_current_user)):
    total_locations = await db.locations.count_documents({})
    total_rooms = await db.rooms.count_documents({})
    total_bookings = await db.bookings.count_documents({})
    active_bookings = await db.bookings.count_documents({
        "start_time": {"$lte": datetime.utcnow()},
        "end_time": {"$gte": datetime.utcnow()},
        "status": "confirmed"
    })
    
    if current_user.role == UserRole.ADMIN:
        total_users = await db.users.count_documents({})
    else:
        total_users = None
        total_bookings = await db.bookings.count_documents({"user_id": current_user.id})
    
    return {
        "total_locations": total_locations,
        "total_rooms": total_rooms,
        "total_bookings": total_bookings,
        "active_bookings": active_bookings,
        "total_users": total_users
    }

# Add your routes to the router instead of directly to app
@api_router.get("/")
async def root():
    return {"message": "Conference Room Booking System API", "status": "running"}

@app.get("/")
async def app_root():
    return {"message": "Conference Room Booking System", "docs": "/docs"}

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
    logger.info("Conference Room Booking System started successfully")

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
