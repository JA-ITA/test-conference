
import requests
import sys
from datetime import datetime, timedelta
import json

class ConferenceRoomBookingTester:
    def __init__(self, base_url="https://8d2f0b3a-a390-4db6-a180-2d4ee91a53ed.preview.emergentagent.com/api"):
        self.base_url = base_url
        self.token = None
        self.user_data = None
        self.tests_run = 0
        self.tests_passed = 0
        self.locations = []
        self.rooms = []
        self.equipment = []
        self.booking_id = None

    def run_test(self, name, method, endpoint, expected_status, data=None, params=None):
        """Run a single API test"""
        url = f"{self.base_url}/{endpoint}"
        headers = {'Content-Type': 'application/json'}
        if self.token:
            headers['Authorization'] = f'Bearer {self.token}'

        self.tests_run += 1
        print(f"\n🔍 Testing {name}...")
        
        try:
            if method == 'GET':
                response = requests.get(url, headers=headers, params=params)
            elif method == 'POST':
                response = requests.post(url, json=data, headers=headers)
            elif method == 'PUT':
                response = requests.put(url, json=data, headers=headers)
            elif method == 'DELETE':
                response = requests.delete(url, headers=headers)

            success = response.status_code == expected_status
            if success:
                self.tests_passed += 1
                print(f"✅ Passed - Status: {response.status_code}")
                try:
                    return success, response.json()
                except:
                    return success, {}
            else:
                print(f"❌ Failed - Expected {expected_status}, got {response.status_code}")
                try:
                    print(f"Response: {response.json()}")
                except:
                    print(f"Response: {response.text}")
                return False, {}

        except Exception as e:
            print(f"❌ Failed - Error: {str(e)}")
            return False, {}

    def test_login(self, email, password):
        """Test login and get token"""
        success, response = self.run_test(
            "Admin Login",
            "POST",
            "auth/login",
            200,
            data={"email": email, "password": password}
        )
        if success and 'access_token' in response:
            self.token = response['access_token']
            self.user_data = response['user']
            return True
        return False

    def test_get_current_user(self):
        """Test getting current user info"""
        success, response = self.run_test(
            "Get Current User",
            "GET",
            "auth/me",
            200
        )
        return success

    def test_get_dashboard_stats(self):
        """Test getting dashboard stats"""
        success, response = self.run_test(
            "Get Dashboard Stats",
            "GET",
            "dashboard/stats",
            200
        )
        if success:
            print(f"Dashboard Stats: {json.dumps(response, indent=2)}")
        return success

    def test_get_locations(self):
        """Test getting locations"""
        success, response = self.run_test(
            "Get Locations",
            "GET",
            "locations",
            200
        )
        if success and len(response) > 0:
            self.locations = response
            print(f"Found {len(response)} locations")
        return success

    def test_get_rooms(self):
        """Test getting rooms"""
        success, response = self.run_test(
            "Get Rooms",
            "GET",
            "rooms",
            200
        )
        if success and len(response) > 0:
            self.rooms = response
            print(f"Found {len(response)} rooms")
        return success

    def test_get_equipment(self):
        """Test getting equipment"""
        success, response = self.run_test(
            "Get Equipment",
            "GET",
            "equipment",
            200
        )
        if success and len(response) > 0:
            self.equipment = response
            print(f"Found {len(response)} equipment items")
        return success

    def test_create_booking(self):
        """Test creating a booking"""
        if not self.rooms:
            print("❌ No rooms available to book")
            return False
            
        room = self.rooms[0]
        equipment_requests = []
        
        # Add equipment requests if available
        if self.equipment and len(self.equipment) > 0:
            equipment_requests = [
                {"equipment_id": self.equipment[0]["id"], "quantity": 1}
            ]
        
        # Create booking data
        start_time = datetime.now() + timedelta(days=1)
        end_time = start_time + timedelta(hours=2)
        
        booking_data = {
            "room_id": room["id"],
            "title": "Test Booking",
            "description": "This is a test booking created by automated tests",
            "start_time": start_time.isoformat(),
            "end_time": end_time.isoformat(),
            "catering_requests": [
                {"item_type": "coffee_break", "quantity": 5, "notes": "Test catering"}
            ],
            "equipment_requests": equipment_requests
        }
        
        success, response = self.run_test(
            "Create Booking",
            "POST",
            "bookings",
            200,
            data=booking_data
        )
        
        if success and "id" in response:
            self.booking_id = response["id"]
            print(f"Created booking with ID: {self.booking_id}")
            return True
        return False

    def test_get_bookings(self):
        """Test getting bookings"""
        success, response = self.run_test(
            "Get Bookings",
            "GET",
            "bookings",
            200
        )
        if success:
            print(f"Found {len(response)} bookings")
        return success

    def test_cancel_booking(self):
        """Test cancelling a booking"""
        if not self.booking_id:
            print("❌ No booking to cancel")
            return False
            
        success, response = self.run_test(
            "Cancel Booking",
            "DELETE",
            f"bookings/{self.booking_id}",
            200
        )
        return success

    def test_admin_get_users(self):
        """Test admin getting all users"""
        success, response = self.run_test(
            "Admin Get Users",
            "GET",
            "users",
            200
        )
        if success:
            print(f"Found {len(response)} users")
        return success

def main():
    # Setup
    tester = ConferenceRoomBookingTester()
    
    # Run tests
    if not tester.test_login("admin@company.com", "admin123"):
        print("❌ Admin login failed, stopping tests")
        return 1

    # Test user info
    tester.test_get_current_user()
    
    # Test dashboard stats
    tester.test_get_dashboard_stats()
    
    # Test getting locations, rooms, and equipment
    tester.test_get_locations()
    tester.test_get_rooms()
    tester.test_get_equipment()
    
    # Test booking flow
    tester.test_create_booking()
    tester.test_get_bookings()
    tester.test_cancel_booking()
    
    # Test admin functionality
    tester.test_admin_get_users()

    # Print results
    print(f"\n📊 Tests passed: {tester.tests_passed}/{tester.tests_run}")
    return 0 if tester.tests_passed == tester.tests_run else 1

if __name__ == "__main__":
    sys.exit(main())
