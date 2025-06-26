
import requests
import sys
from datetime import datetime, timedelta
import json

class EnhancedConferenceRoomBookingTester:
    def __init__(self, base_url="https://86c9fdaa-0cb1-45a5-9496-44b7583dde15.preview.emergentagent.com/api"):
        self.base_url = base_url
        self.token = None
        self.user_data = None
        self.tests_run = 0
        self.tests_passed = 0
        self.locations = []
        self.rooms = []
        self.equipment = []
        self.meeting_id = None
        self.user_id = None
        self.audit_logs = []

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

    def test_get_recent_meetings(self):
        """Test getting recent meetings for dashboard"""
        success, response = self.run_test(
            "Get Recent Meetings",
            "GET",
            "dashboard/recent-meetings",
            200
        )
        if success:
            print(f"Found {len(response)} recent meetings")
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

    def test_create_meeting(self):
        """Test creating a meeting with enhanced features"""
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
        
        # Create meeting data with enhanced features
        start_time = datetime.now() + timedelta(days=1)
        end_time = start_time + timedelta(hours=2)
        
        meeting_data = {
            "title": "Enhanced Test Meeting",
            "description": "This is a test meeting created by automated tests",
            "notes": "Meeting agenda: 1. Introduction 2. Discussion 3. Action Items",
            "room_id": room["id"],
            "start_time": start_time.isoformat(),
            "end_time": end_time.isoformat(),
            "invitees": [
                {"email": "test1@example.com", "name": "Test User 1"},
                {"email": "test2@example.com", "name": "Test User 2"}
            ],
            "catering_requests": [
                {"item_type": "coffee_break", "quantity": 5, "notes": "Include vegan options"},
                {"item_type": "lunch", "quantity": 10, "notes": "Vegetarian options required"}
            ],
            "equipment_requests": equipment_requests
        }
        
        success, response = self.run_test(
            "Create Enhanced Meeting",
            "POST",
            "meetings",
            201,
            data=meeting_data
        )
        
        if success and "id" in response:
            self.meeting_id = response["id"]
            print(f"Created meeting with ID: {self.meeting_id}")
            return True
        return False

    def test_get_meetings(self):
        """Test getting meetings with filtering"""
        success, response = self.run_test(
            "Get All Meetings",
            "GET",
            "meetings",
            200
        )
        if success:
            print(f"Found {len(response)} meetings")
        
        # Test with search parameter
        success, response = self.run_test(
            "Get Meetings with Search",
            "GET",
            "meetings",
            200,
            params={"search": "Test"}
        )
        if success:
            print(f"Found {len(response)} meetings matching search term")
        
        return success

    def test_get_meeting_by_id(self):
        """Test getting a specific meeting"""
        if not self.meeting_id:
            print("❌ No meeting to retrieve")
            return False
            
        success, response = self.run_test(
            "Get Meeting by ID",
            "GET",
            f"meetings/{self.meeting_id}",
            200
        )
        if success:
            print(f"Retrieved meeting: {response['title']}")
        return success

    def test_update_meeting(self):
        """Test updating a meeting"""
        if not self.meeting_id:
            print("❌ No meeting to update")
            return False
            
        update_data = {
            "title": "Updated Test Meeting",
            "notes": "Updated agenda and notes for the meeting"
        }
        
        success, response = self.run_test(
            "Update Meeting",
            "PUT",
            f"meetings/{self.meeting_id}",
            200,
            data=update_data
        )
        if success:
            print(f"Updated meeting: {response['title']}")
        return success

    def test_check_room_availability(self):
        """Test checking room availability"""
        if not self.rooms:
            print("❌ No rooms to check availability")
            return False
            
        room = self.rooms[0]
        start_time = datetime.now() + timedelta(days=2)
        end_time = start_time + timedelta(hours=2)
        
        success, response = self.run_test(
            "Check Room Availability",
            "GET",
            f"rooms/{room['id']}/availability",
            200,
            params={
                "start_date": start_time.isoformat(),
                "end_date": end_time.isoformat()
            }
        )
        if success:
            print(f"Room availability: {'Available' if response['is_available'] else 'Not Available'}")
        return success

    def test_cancel_meeting(self):
        """Test cancelling a meeting"""
        if not self.meeting_id:
            print("❌ No meeting to cancel")
            return False
            
        success, response = self.run_test(
            "Cancel Meeting",
            "DELETE",
            f"meetings/{self.meeting_id}",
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
        if success and len(response) > 0:
            print(f"Found {len(response)} users")
            # Save a user ID for later tests
            self.user_id = response[0]["id"]
        return success

    def test_admin_update_user(self):
        """Test admin updating a user"""
        if not self.user_id:
            print("❌ No user to update")
            return False
            
        update_data = {
            "full_name": f"Updated Test User {datetime.now().strftime('%H%M%S')}"
        }
        
        success, response = self.run_test(
            "Admin Update User",
            "PUT",
            f"users/{self.user_id}",
            200,
            data=update_data
        )
        if success:
            print(f"Updated user: {response['full_name']}")
        return success

    def test_admin_reset_password(self):
        """Test admin resetting a user's password"""
        if not self.user_id:
            print("❌ No user to reset password")
            return False
            
        reset_data = {
            "user_id": self.user_id,
            "new_password": "NewTestPassword123"
        }
        
        success, response = self.run_test(
            "Admin Reset Password",
            "POST",
            "auth/admin-reset-password",
            200,
            data=reset_data
        )
        return success

    def test_change_password(self):
        """Test changing own password"""
        change_data = {
            "current_password": "admin123",
            "new_password": "admin123"  # Same password to avoid actual change
        }
        
        success, response = self.run_test(
            "Change Password",
            "POST",
            "auth/change-password",
            200,
            data=change_data
        )
        return success

    def test_get_audit_logs(self):
        """Test getting audit logs"""
        success, response = self.run_test(
            "Get Audit Logs",
            "GET",
            "audit-logs",
            200
        )
        if success and "logs" in response:
            self.audit_logs = response["logs"]
            print(f"Found {len(self.audit_logs)} audit logs")
        return success

    def test_filter_audit_logs(self):
        """Test filtering audit logs"""
        if not self.audit_logs:
            print("❌ No audit logs to filter")
            return False
            
        # Get a sample action from existing logs
        if len(self.audit_logs) > 0:
            sample_action = self.audit_logs[0]["action"]
            
            success, response = self.run_test(
                "Filter Audit Logs by Action",
                "GET",
                "audit-logs",
                200,
                params={"action": sample_action}
            )
            if success and "logs" in response:
                print(f"Found {len(response['logs'])} logs with action '{sample_action}'")
            return success
        return False

    def test_send_custom_notification(self):
        """Test sending custom notification"""
        notification_data = {
            "recipients": ["test@example.com"],
            "subject": "Test Notification",
            "body": "This is a test notification from the automated test suite."
        }
        
        success, response = self.run_test(
            "Send Custom Notification",
            "POST",
            "notifications/send-custom",
            200,
            data=notification_data
        )
        return success

def main():
    # Setup
    tester = EnhancedConferenceRoomBookingTester()
    
    # Run tests
    if not tester.test_login("admin@company.com", "admin123"):
        print("❌ Admin login failed, stopping tests")
        return 1

    # Test user info and authentication
    tester.test_get_current_user()
    tester.test_change_password()
    
    # Test dashboard features
    tester.test_get_dashboard_stats()
    tester.test_get_recent_meetings()
    
    # Test getting locations, rooms, and equipment
    tester.test_get_locations()
    tester.test_get_rooms()
    tester.test_get_equipment()
    
    # Test enhanced meeting management
    tester.test_create_meeting()
    tester.test_get_meetings()
    tester.test_get_meeting_by_id()
    tester.test_update_meeting()
    tester.test_check_room_availability()
    tester.test_cancel_meeting()
    
    # Test admin functionality
    tester.test_admin_get_users()
    tester.test_admin_update_user()
    tester.test_admin_reset_password()
    
    # Test audit and notification features
    tester.test_get_audit_logs()
    tester.test_filter_audit_logs()
    tester.test_send_custom_notification()

    # Print results
    print(f"\n📊 Tests passed: {tester.tests_passed}/{tester.tests_run}")
    return 0 if tester.tests_passed == tester.tests_run else 1

if __name__ == "__main__":
    sys.exit(main())
