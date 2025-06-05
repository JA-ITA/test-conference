
from motor.motor_asyncio import AsyncIOMotorClient
import asyncio

async def check_admin():
    client = AsyncIOMotorClient('mongodb://localhost:27017')
    db = client['conference_booking_db']
    admin = await db.users.find_one({'email': 'admin@company.com'})
    print("Admin user:", admin)
    
    # Check collections
    collections = await db.list_collection_names()
    print("Collections:", collections)
    
    # Check if there are any users
    users_count = await db.users.count_documents({})
    print(f"Total users: {users_count}")
    
    if users_count > 0:
        users = await db.users.find().to_list(10)
        print("Sample users:")
        for user in users:
            print(f"  - {user.get('email', 'No email')} (ID: {user.get('id', 'No ID')})")

asyncio.run(check_admin())
