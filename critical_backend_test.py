import requests
import sys
from datetime import datetime, timedelta
import json

class CriticalBackendTester:
    def __init__(self, base_url="https://testfix-1.preview.emergentagent.com/api"):
        self.base_url = base_url
        self.token = None
        self.critical_issues = []

    def login_admin(self):
        """Login as admin"""
        url = f"{self.base_url}/auth/login"
        data = {"email": "admin@company.com", "password": "admin123"}
        
        try:
            response = requests.post(url, json=data)
            if response.status_code == 200:
                result = response.json()
                self.token = result['access_token']
                print("✅ Admin login successful")
                return True
            else:
                self.critical_issues.append(f"Admin login failed: {response.status_code}")
                return False
        except Exception as e:
            self.critical_issues.append(f"Admin login error: {str(e)}")
            return False

    def test_api_endpoint(self, name, method, endpoint, expected_status=200, data=None, params=None):
        """Test a single API endpoint"""
        url = f"{self.base_url}/{endpoint}"
        headers = {'Content-Type': 'application/json'}
        if self.token:
            headers['Authorization'] = f'Bearer {self.token}'

        try:
            if method == 'GET':
                response = requests.get(url, headers=headers, params=params)
            elif method == 'POST':
                response = requests.post(url, json=data, headers=headers)
            elif method == 'PUT':
                response = requests.put(url, json=data, headers=headers)
            elif method == 'DELETE':
                response = requests.delete(url, headers=headers)

            if response.status_code == expected_status:
                print(f"✅ {name}: {response.status_code}")
                try:
                    return True, response.json()
                except:
                    return True, {}
            else:
                print(f"❌ {name}: Expected {expected_status}, got {response.status_code}")
                try:
                    print(f"   Response: {response.json()}")
                except:
                    print(f"   Response: {response.text}")
                self.critical_issues.append(f"{name}: Status {response.status_code}")
                return False, {}

        except Exception as e:
            print(f"❌ {name}: Error - {str(e)}")
            self.critical_issues.append(f"{name}: {str(e)}")
            return False, {}

    def run_critical_tests(self):
        """Run critical backend API tests"""
        print("🔍 Running Critical Backend API Tests")
        print("=" * 50)
        
        # Login first
        if not self.login_admin():
            print("❌ Cannot proceed without admin login")
            return False

        # Test critical endpoints
        success, user_data = self.test_api_endpoint("Get Current User", "GET", "auth/me")
        
        success, locations = self.test_api_endpoint("Get Locations", "GET", "locations")
        
        success, rooms = self.test_api_endpoint("Get Rooms", "GET", "rooms")
        
        success, meetings = self.test_api_endpoint("Get Meetings", "GET", "meetings")
        
        success, users = self.test_api_endpoint("Get Users (Admin)", "GET", "users")
        
        success, dashboard = self.test_api_endpoint("Get Dashboard Stats", "GET", "dashboard/stats")
        
        success, audit = self.test_api_endpoint("Get Audit Logs", "GET", "audit-logs")
        
        # Test room availability if we have rooms
        if rooms and len(rooms) > 0:
            room_id = rooms[0]['id']
            tomorrow = (datetime.now() + timedelta(days=1)).strftime('%Y-%m-%d')
            success, availability = self.test_api_endpoint(
                "Check Room Availability", 
                "GET", 
                f"rooms/{room_id}/availability-detailed",
                params={"date": tomorrow, "duration_hours": 2}
            )

        # Test creating a meeting if we have rooms
        if rooms and len(rooms) > 0:
            room_id = rooms[0]['id']
            start_time = datetime.now() + timedelta(days=5)  # Far future to avoid conflicts
            end_time = start_time + timedelta(hours=1)
            
            meeting_data = {
                "title": "Critical Test Meeting",
                "room_id": room_id,
                "start_time": start_time.isoformat(),
                "end_time": end_time.isoformat()
            }
            
            success, meeting = self.test_api_endpoint(
                "Create Meeting", 
                "POST", 
                "meetings",
                data=meeting_data
            )
            
            # If meeting created, test getting it
            if success and 'id' in meeting:
                meeting_id = meeting['id']
                success, retrieved = self.test_api_endpoint(
                    "Get Meeting by ID", 
                    "GET", 
                    f"meetings/{meeting_id}"
                )
                
                # Test updating the meeting
                update_data = {"title": "Updated Critical Test Meeting"}
                success, updated = self.test_api_endpoint(
                    "Update Meeting", 
                    "PUT", 
                    f"meetings/{meeting_id}",
                    data=update_data
                )
                
                # Test cancelling the meeting
                success, cancelled = self.test_api_endpoint(
                    "Cancel Meeting", 
                    "DELETE", 
                    f"meetings/{meeting_id}"
                )

        # Test user management
        if users and len(users) > 0:
            user_id = users[0]['id']
            update_data = {"full_name": f"Test Update {datetime.now().strftime('%H%M%S')}"}
            success, updated_user = self.test_api_endpoint(
                "Update User", 
                "PUT", 
                f"users/{user_id}",
                data=update_data
            )

        print("\n" + "=" * 50)
        print("📊 Critical Test Results")
        print("=" * 50)
        
        if self.critical_issues:
            print(f"❌ Found {len(self.critical_issues)} critical issues:")
            for issue in self.critical_issues:
                print(f"  - {issue}")
            return False
        else:
            print("✅ All critical backend APIs are working correctly!")
            return True

def main():
    tester = CriticalBackendTester()
    success = tester.run_critical_tests()
    return 0 if success else 1

if __name__ == "__main__":
    sys.exit(main())