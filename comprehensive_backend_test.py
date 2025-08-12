import requests
import sys
from datetime import datetime, timedelta
import json
import time

class ComprehensiveConferenceRoomBookingTester:
    def __init__(self, base_url="https://testfix-1.preview.emergentagent.com/api"):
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
        self.new_user_id = None
        self.audit_logs = []
        self.critical_failures = []

    def run_test(self, name, method, endpoint, expected_status, data=None, params=None, critical=False):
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
            elif method == 'PATCH':
                response = requests.patch(url, json=data, headers=headers)

            success = response.status_code == expected_status
            if success:
                self.tests_passed += 1
                print(f"✅ Passed - Status: {response.status_code}")
                try:
                    return success, response.json()
                except:
                    return success, {}
            else:
                if critical:
                    self.critical_failures.append(f"{name}: Expected {expected_status}, got {response.status_code}")
                print(f"❌ Failed - Expected {expected_status}, got {response.status_code}")
                try:
                    print(f"Response: {response.json()}")
                except:
                    print(f"Response: {response.text}")
                return False, {}

        except Exception as e:
            if critical:
                self.critical_failures.append(f"{name}: {str(e)}")
            print(f"❌ Failed - Error: {str(e)}")
            return False, {}

    # Authentication Tests
    def test_admin_login(self):
        """Test admin login with correct credentials"""
        success, response = self.run_test(
            "Admin Login",
            "POST",
            "auth/login",
            200,
            data={"email": "admin@company.com", "password": "admin123"},
            critical=True
        )
        if success and 'access_token' in response:
            self.token = response['access_token']
            self.user_data = response['user']
            print(f"Admin user: {response['user']['full_name']} ({response['user']['role']})")
            return True
        return False

    def test_invalid_login(self):
        """Test login with invalid credentials"""
        success, response = self.run_test(
            "Invalid Login",
            "POST",
            "auth/login",
            401,
            data={"email": "admin@company.com", "password": "wrongpassword"}
        )
        return success

    def test_get_current_user(self):
        """Test getting current user info"""
        success, response = self.run_test(
            "Get Current User",
            "GET",
            "auth/me",
            200,
            critical=True
        )
        return success

    def test_logout(self):
        """Test logout functionality"""
        success, response = self.run_test(
            "Logout",
            "POST",
            "auth/logout",
            200
        )
        return success

    # User Registration and Approval Workflow
    def test_user_registration(self):
        """Test new user registration"""
        registration_data = {
            "email": f"testuser{int(time.time())}@company.com",
            "password": "TestPassword123",
            "full_name": "Test User Registration",
            "role": "user"
        }
        
        success, response = self.run_test(
            "User Registration",
            "POST",
            "auth/register",
            200,
            data=registration_data,
            critical=True
        )
        
        if success and 'user_id' in response:
            self.new_user_id = response['user_id']
            print(f"New user registered with ID: {self.new_user_id}")
            return True
        return False

    def test_get_pending_users(self):
        """Test getting users pending approval"""
        success, response = self.run_test(
            "Get Pending Users",
            "GET",
            "users/pending-approval",
            200
        )
        if success:
            print(f"Found {len(response)} pending users")
        return success

    def test_approve_user(self):
        """Test approving a pending user"""
        if not self.new_user_id:
            print("❌ No new user to approve")
            return False
            
        approval_data = {
            "user_id": self.new_user_id,
            "status": "approved",
            "reason": "Test approval"
        }
        
        success, response = self.run_test(
            "Approve User",
            "POST",
            "auth/approve-user",
            200,
            data=approval_data
        )
        return success

    # Location Management Tests
    def test_get_locations(self):
        """Test getting all locations"""
        success, response = self.run_test(
            "Get Locations",
            "GET",
            "locations",
            200,
            critical=True
        )
        if success and len(response) > 0:
            self.locations = response
            print(f"Found {len(response)} locations")
            for loc in response:
                print(f"  - {loc['name']}: {loc['address']}")
        return success

    def test_create_location(self):
        """Test creating a new location"""
        location_data = {
            "name": f"Test Location {int(time.time())}",
            "address": "123 Test Street, Test City",
            "description": "Test location created by automated tests"
        }
        
        success, response = self.run_test(
            "Create Location",
            "POST",
            "locations",
            200,
            data=location_data
        )
        
        if success and 'id' in response:
            print(f"Created location: {response['name']} with ID: {response['id']}")
            # Add to locations list for cleanup
            self.locations.append(response)
        return success

    def test_update_location(self):
        """Test updating a location"""
        if not self.locations:
            print("❌ No locations to update")
            return False
            
        location_id = self.locations[0]['id']
        update_data = {
            "description": f"Updated description at {datetime.now().isoformat()}"
        }
        
        success, response = self.run_test(
            "Update Location",
            "PUT",
            f"locations/{location_id}",
            200,
            data=update_data
        )
        return success

    # Room Management Tests
    def test_get_rooms(self):
        """Test getting all rooms"""
        success, response = self.run_test(
            "Get Rooms",
            "GET",
            "rooms",
            200,
            critical=True
        )
        if success and len(response) > 0:
            self.rooms = response
            print(f"Found {len(response)} rooms")
            for room in response:
                print(f"  - {room['name']}: Capacity {room['capacity']}")
        return success

    def test_get_room_by_id(self):
        """Test getting a specific room"""
        if not self.rooms:
            print("❌ No rooms to retrieve")
            return False
            
        room_id = self.rooms[0]['id']
        success, response = self.run_test(
            "Get Room by ID",
            "GET",
            f"rooms/{room_id}",
            200
        )
        return success

    def test_create_room(self):
        """Test creating a new room"""
        if not self.locations:
            print("❌ No locations available for room creation")
            return False
            
        room_data = {
            "name": f"Test Room {int(time.time())}",
            "location_id": self.locations[0]['id'],
            "capacity": 8,
            "description": "Test room created by automated tests",
            "equipment": [
                {"name": "Projector", "quantity": 1},
                {"name": "Whiteboard", "quantity": 1}
            ],
            "features": ["Wi-Fi", "Air Conditioning"]
        }
        
        success, response = self.run_test(
            "Create Room",
            "POST",
            "rooms",
            200,
            data=room_data
        )
        
        if success and 'id' in response:
            print(f"Created room: {response['name']} with ID: {response['id']}")
            self.rooms.append(response)
        return success

    def test_update_room(self):
        """Test updating a room"""
        if not self.rooms:
            print("❌ No rooms to update")
            return False
            
        room_id = self.rooms[0]['id']
        update_data = {
            "capacity": 15,
            "description": f"Updated room description at {datetime.now().isoformat()}"
        }
        
        success, response = self.run_test(
            "Update Room",
            "PUT",
            f"rooms/{room_id}",
            200,
            data=update_data
        )
        return success

    # Equipment Management Tests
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

    def test_create_equipment(self):
        """Test creating equipment"""
        if not self.locations:
            print("❌ No locations available for equipment creation")
            return False
            
        equipment_data = {
            "name": f"Test Equipment {int(time.time())}",
            "location_id": self.locations[0]['id'],
            "quantity_available": 5,
            "description": "Test equipment created by automated tests"
        }
        
        success, response = self.run_test(
            "Create Equipment",
            "POST",
            "equipment",
            200,
            data=equipment_data
        )
        return success

    # Meeting/Booking Management Tests
    def test_create_meeting(self):
        """Test creating a meeting with conflict detection"""
        if not self.rooms:
            print("❌ No rooms available to book")
            return False
            
        room = self.rooms[0]
        # Use a time further in the future to avoid conflicts
        start_time = datetime.now() + timedelta(days=3)
        end_time = start_time + timedelta(hours=2)
        
        meeting_data = {
            "title": "Comprehensive Test Meeting",
            "description": "Meeting created by comprehensive backend tests",
            "notes": "Test meeting agenda and notes",
            "room_id": room["id"],
            "start_time": start_time.isoformat(),
            "end_time": end_time.isoformat(),
            "invitees": [
                {"email": "participant1@company.com", "name": "Participant One"},
                {"email": "participant2@company.com", "name": "Participant Two"}
            ],
            "catering_requests": [
                {"item_type": "coffee_break", "quantity": 8, "notes": "Include decaf options"}
            ],
            "equipment_requests": []
        }
        
        # Add equipment request if available
        if self.equipment:
            meeting_data["equipment_requests"] = [
                {"equipment_id": self.equipment[0]["id"], "quantity": 1}
            ]
        
        success, response = self.run_test(
            "Create Meeting",
            "POST",
            "meetings",
            200,  # API returns 200, not 201
            data=meeting_data,
            critical=True
        )
        
        if success and "id" in response:
            self.meeting_id = response["id"]
            print(f"Created meeting with ID: {self.meeting_id}")
            return True
        return False

    def test_conflict_detection(self):
        """Test meeting conflict detection"""
        if not self.rooms:
            print("❌ No room for conflict test")
            return False
            
        # Try to create a conflicting meeting with existing meeting
        room = self.rooms[0]
        # Use same time as the meeting we just created
        start_time = datetime.now() + timedelta(days=3)
        end_time = start_time + timedelta(hours=1)  # Overlapping time
        
        conflicting_meeting_data = {
            "title": "Conflicting Test Meeting",
            "room_id": room["id"],
            "start_time": start_time.isoformat(),
            "end_time": end_time.isoformat()
        }
        
        success, response = self.run_test(
            "Test Conflict Detection",
            "POST",
            "meetings",
            400,  # Should fail with conflict
            data=conflicting_meeting_data
        )
        return success

    def test_get_meetings(self):
        """Test getting meetings with various filters"""
        success, response = self.run_test(
            "Get All Meetings",
            "GET",
            "meetings",
            200
        )
        if success:
            print(f"Found {len(response)} meetings")
        
        # Test with search
        success2, response2 = self.run_test(
            "Get Meetings with Search",
            "GET",
            "meetings",
            200,
            params={"search": "Test"}
        )
        if success2:
            print(f"Found {len(response2)} meetings matching search")
        
        return success and success2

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
            "title": "Updated Comprehensive Test Meeting",
            "notes": "Updated meeting notes and agenda"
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

    # Room Availability Tests
    def test_room_availability_detailed(self):
        """Test detailed room availability checking"""
        if not self.rooms:
            print("❌ No rooms to check availability")
            return False
            
        room = self.rooms[0]
        tomorrow = (datetime.now() + timedelta(days=1)).strftime('%Y-%m-%d')
        
        success, response = self.run_test(
            "Check Detailed Room Availability",
            "GET",
            f"rooms/{room['id']}/availability-detailed",
            200,
            params={"date": tomorrow, "duration_hours": 2}
        )
        
        if success:
            print(f"Room availability for {tomorrow}:")
            if 'slots' in response:
                available_slots = [slot for slot in response['slots'] if slot['is_available']]
                print(f"  - {len(available_slots)} available time slots")
            if 'alternative_times' in response:
                print(f"  - {len(response['alternative_times'])} alternative time suggestions")
        return success

    def test_monthly_calendar(self):
        """Test monthly calendar view"""
        now = datetime.now()
        success, response = self.run_test(
            "Get Monthly Calendar",
            "GET",
            f"calendar/monthly/{now.year}/{now.month}",
            200
        )
        
        if success:
            print(f"Monthly calendar data retrieved for {now.year}-{now.month}")
        return success

    # Admin Panel Tests
    def test_admin_get_users(self):
        """Test admin getting all users"""
        success, response = self.run_test(
            "Admin Get Users",
            "GET",
            "users",
            200,
            critical=True
        )
        if success and len(response) > 0:
            print(f"Found {len(response)} users")
            self.user_id = response[0]["id"]
            for user in response:
                print(f"  - {user['full_name']} ({user['email']}) - {user['status']}")
        return success

    def test_admin_update_user(self):
        """Test admin updating a user"""
        if not self.user_id:
            print("❌ No user to update")
            return False
            
        update_data = {
            "full_name": f"Updated Admin User {datetime.now().strftime('%H%M%S')}"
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

    def test_password_change(self):
        """Test password change functionality"""
        change_data = {
            "current_password": "admin123",
            "new_password": "admin123"  # Same password to avoid disruption
        }
        
        success, response = self.run_test(
            "Change Password",
            "POST",
            "auth/change-password",
            200,
            data=change_data
        )
        return success

    def test_admin_reset_password(self):
        """Test admin resetting user password"""
        if not self.user_id:
            print("❌ No user for password reset")
            return False
            
        reset_data = {
            "user_id": self.user_id,
            "new_password": "TempPassword123"
        }
        
        success, response = self.run_test(
            "Admin Reset Password",
            "POST",
            "auth/admin-reset-password",
            200,
            data=reset_data
        )
        return success

    # Audit and Logging Tests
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
            if self.audit_logs:
                print(f"Recent actions: {[log['action'] for log in self.audit_logs[:3]]}")
        return success

    def test_filter_audit_logs(self):
        """Test filtering audit logs"""
        success, response = self.run_test(
            "Filter Audit Logs",
            "GET",
            "audit-logs",
            200,
            params={"action": "user_login"}
        )
        if success and "logs" in response:
            print(f"Found {len(response['logs'])} login audit logs")
        return success

    # Notification Tests
    def test_send_custom_notification(self):
        """Test sending custom notifications"""
        notification_data = {
            "recipients": ["test@company.com"],
            "subject": "Test Notification from Backend Tests",
            "body": "This is a test notification sent by the comprehensive backend test suite."
        }
        
        success, response = self.run_test(
            "Send Custom Notification",
            "POST",
            "notifications/send-custom",
            200,
            data=notification_data
        )
        return success

    def test_get_notification_templates(self):
        """Test getting notification templates"""
        success, response = self.run_test(
            "Get Notification Templates",
            "GET",
            "notification-templates",
            200
        )
        if success:
            print(f"Found {len(response)} notification templates")
        return success

    # Dashboard Tests
    def test_dashboard_stats(self):
        """Test dashboard statistics"""
        success, response = self.run_test(
            "Get Dashboard Stats",
            "GET",
            "dashboard/stats",
            200,
            critical=True
        )
        if success:
            print("Dashboard Statistics:")
            for key, value in response.items():
                print(f"  - {key}: {value}")
        return success

    def test_recent_meetings(self):
        """Test getting recent meetings for dashboard"""
        success, response = self.run_test(
            "Get Recent Meetings",
            "GET",
            "dashboard/recent-meetings",
            200
        )
        if success:
            print(f"Found {len(response)} recent meetings for dashboard")
        return success

    # Custom Fields Tests
    def test_get_custom_fields(self):
        """Test getting custom booking fields"""
        success, response = self.run_test(
            "Get Custom Fields",
            "GET",
            "custom-fields",
            200
        )
        if success:
            print(f"Found {len(response)} custom fields")
        return success

    # Cleanup Tests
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
        if success:
            print("Meeting cancelled successfully")
        return success

    def run_comprehensive_tests(self):
        """Run all comprehensive tests in logical order"""
        print("🚀 Starting Comprehensive Conference Room Booking System Backend Tests")
        print("=" * 80)
        
        # Phase 1: Authentication Tests
        print("\n📋 Phase 1: Authentication & User Management Tests")
        if not self.test_admin_login():
            print("❌ Critical: Admin login failed, stopping tests")
            return False
            
        self.test_invalid_login()
        self.test_get_current_user()
        self.test_user_registration()
        self.test_get_pending_users()
        self.test_approve_user()
        self.test_password_change()
        self.test_logout()
        
        # Re-login for remaining tests
        if not self.test_admin_login():
            print("❌ Critical: Re-login failed")
            return False
        
        # Phase 2: Location & Room Management
        print("\n📋 Phase 2: Location & Room Management Tests")
        self.test_get_locations()
        self.test_create_location()
        self.test_update_location()
        self.test_get_rooms()
        self.test_get_room_by_id()
        self.test_create_room()
        self.test_update_room()
        
        # Phase 3: Equipment Management
        print("\n📋 Phase 3: Equipment Management Tests")
        self.test_get_equipment()
        self.test_create_equipment()
        
        # Phase 4: Meeting Management & Conflict Detection
        print("\n📋 Phase 4: Meeting Management & Conflict Detection Tests")
        self.test_create_meeting()
        self.test_conflict_detection()
        self.test_get_meetings()
        self.test_get_meeting_by_id()
        self.test_update_meeting()
        
        # Phase 5: Room Availability & Calendar
        print("\n📋 Phase 5: Room Availability & Calendar Tests")
        self.test_room_availability_detailed()
        self.test_monthly_calendar()
        
        # Phase 6: Admin Panel Functions
        print("\n📋 Phase 6: Admin Panel Functions Tests")
        self.test_admin_get_users()
        self.test_admin_update_user()
        self.test_admin_reset_password()
        
        # Phase 7: Dashboard & Analytics
        print("\n📋 Phase 7: Dashboard & Analytics Tests")
        self.test_dashboard_stats()
        self.test_recent_meetings()
        
        # Phase 8: Audit & Notifications
        print("\n📋 Phase 8: Audit & Notifications Tests")
        self.test_get_audit_logs()
        self.test_filter_audit_logs()
        self.test_send_custom_notification()
        self.test_get_notification_templates()
        
        # Phase 9: Custom Fields
        print("\n📋 Phase 9: Custom Fields Tests")
        self.test_get_custom_fields()
        
        # Phase 10: Cleanup
        print("\n📋 Phase 10: Cleanup Tests")
        self.test_cancel_meeting()
        
        return True

def main():
    tester = ComprehensiveConferenceRoomBookingTester()
    
    # Run comprehensive test suite
    tester.run_comprehensive_tests()
    
    # Print final results
    print("\n" + "=" * 80)
    print("📊 COMPREHENSIVE TEST RESULTS")
    print("=" * 80)
    print(f"Total Tests Run: {tester.tests_run}")
    print(f"Tests Passed: {tester.tests_passed}")
    print(f"Tests Failed: {tester.tests_run - tester.tests_passed}")
    print(f"Success Rate: {(tester.tests_passed/tester.tests_run)*100:.1f}%")
    
    if tester.critical_failures:
        print(f"\n❌ CRITICAL FAILURES ({len(tester.critical_failures)}):")
        for failure in tester.critical_failures:
            print(f"  - {failure}")
    
    if tester.tests_passed == tester.tests_run:
        print("\n🎉 ALL TESTS PASSED! Backend APIs are working correctly.")
        return 0
    else:
        print(f"\n⚠️  {tester.tests_run - tester.tests_passed} tests failed. Review the issues above.")
        return 1

if __name__ == "__main__":
    sys.exit(main())