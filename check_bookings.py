
from motor.motor_asyncio import AsyncIOMotorClient
import asyncio
import json
from bson import ObjectId

class JSONEncoder(json.JSONEncoder):
    def default(self, obj):
        if isinstance(obj, ObjectId):
            return str(obj)
        if hasattr(obj, 'isoformat'):
            return obj.isoformat()
        return super(JSONEncoder, self).default(obj)

async def check_bookings():
    client = AsyncIOMotorClient('mongodb://localhost:27017')
    db = client['conference_booking_db']
    
    # Check bookings collection
    bookings_count = await db.bookings.count_documents({})
    print(f"Total bookings: {bookings_count}")
    
    if bookings_count > 0:
        bookings = await db.bookings.find().to_list(10)
        print("Sample bookings:")
        for booking in bookings:
            print(json.dumps(booking, cls=JSONEncoder, indent=2))
            print("-" * 50)

asyncio.run(check_bookings())
