#!/bin/bash
#
# Initial setup script for LK AI
# Creates the first Super Admin account after docker-compose up
#
# Usage: ./init.sh
#

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
CYAN='\033[0;36m'
BOLD='\033[1m'
NC='\033[0m' # No Color

# Database connection settings (match docker-compose.yml)
DB_USER="${DB_USER:-humanize}"
DB_NAME="${DB_NAME:-humanizeai}"
CONTAINER_NAME="humanizeai-db"

print_header() {
    echo ""
    echo -e "${CYAN}╔════════════════════════════════════════════════════╗${NC}"
    echo -e "${CYAN}║${NC}        ${BOLD}LK AI - Create Admin Account${NC}               ${CYAN}║${NC}"
    echo -e "${CYAN}╚════════════════════════════════════════════════════╝${NC}"
    echo ""
}

print_status() {
    echo -e "${BLUE}[INFO]${NC} $1"
}

print_success() {
    echo -e "${GREEN}[OK]${NC} $1"
}

print_warning() {
    echo -e "${YELLOW}[WARN]${NC} $1"
}

print_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

# Execute SQL command via docker
run_sql() {
    local sql="$1"
    docker exec -i "$CONTAINER_NAME" psql -U "$DB_USER" -d "$DB_NAME" -t -c "$sql" 2>/dev/null
}

# Check if database container is running
check_db_container() {
    if ! docker ps --format '{{.Names}}' | grep -q "^${CONTAINER_NAME}$"; then
        print_error "Database container '$CONTAINER_NAME' is not running"
        echo ""
        echo "Please start services first:"
        echo "  docker compose --profile dev up -d"
        echo ""
        exit 1
    fi
}

# Wait for database to be ready
wait_for_db() {
    print_status "Waiting for database..."
    local max_attempts=30
    local attempt=1
    
    while [ $attempt -le $max_attempts ]; do
        if run_sql "SELECT 1" &> /dev/null; then
            print_success "Database is ready"
            return 0
        fi
        echo -n "."
        sleep 1
        attempt=$((attempt + 1))
    done
    
    echo ""
    print_error "Database not ready after ${max_attempts} seconds"
    exit 1
}

# Check existing users
check_existing_users() {
    local count=$(run_sql "SELECT COUNT(*) FROM users" | tr -d ' \n')
    echo "$count"
}

# Create admin user
create_admin_user() {
    local email="$1"
    local password="$2"
    local display_name="$3"
    
    # Check if Python3 and bcrypt are available
    if ! command -v python3 &> /dev/null; then
        print_error "Python3 is required to hash passwords"
        echo "Install Python3 and run: pip3 install bcrypt"
        exit 1
    fi
    
    # Check if bcrypt is installed
    if ! python3 -c "import bcrypt" 2>/dev/null; then
        print_status "Installing bcrypt..."
        pip3 install bcrypt --quiet 2>/dev/null || {
            print_error "Failed to install bcrypt. Run: pip3 install bcrypt"
            exit 1
        }
    fi
    
    # Hash password with bcrypt
    local password_hash=$(python3 -c "
import bcrypt
import sys
password = sys.argv[1]
hashed = bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()
print(hashed)
" "$password")
    
    if [ -z "$password_hash" ]; then
        print_error "Failed to hash password"
        exit 1
    fi
    
    # Escape single quotes in display_name
    local escaped_name="${display_name//\'/\'\'}"
    
    # Insert user with super admin privileges
    local result=$(run_sql "INSERT INTO users (email, password_hash, display_name, is_admin, is_super_admin, created_at, updated_at) 
             VALUES ('$email', '$password_hash', '$escaped_name', true, true, NOW(), NOW())
             ON CONFLICT (email) DO UPDATE SET 
                is_admin = true, 
                is_super_admin = true,
                password_hash = EXCLUDED.password_hash,
                updated_at = NOW()
             RETURNING email")
    
    if [ -n "$result" ]; then
        return 0
    else
        return 1
    fi
}

# Main
main() {
    print_header
    
    # Check docker
    if ! command -v docker &> /dev/null; then
        print_error "Docker is not installed"
        exit 1
    fi
    
    check_db_container
    wait_for_db
    
    # Check existing users
    local user_count=$(check_existing_users)
    if [ "$user_count" -gt 0 ] 2>/dev/null; then
        print_warning "Found $user_count existing user(s) in database"
        echo ""
        read -p "Create another admin account? (y/N): " confirm
        if [[ ! "$confirm" =~ ^[Yy]$ ]]; then
            echo "Cancelled."
            exit 0
        fi
    fi
    
    echo ""
    echo -e "${BOLD}Enter Admin Account Details${NC}"
    echo "────────────────────────────────────────────"
    echo ""
    
    # Get email
    while true; do
        read -p "Email: " admin_email
        if [[ "$admin_email" =~ ^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$ ]]; then
            break
        else
            print_error "Invalid email format"
        fi
    done
    
    # Get password
    while true; do
        read -s -p "Password (min 8 chars): " admin_password
        echo ""
        
        if [ ${#admin_password} -lt 8 ]; then
            print_error "Password must be at least 8 characters"
            continue
        fi
        
        read -s -p "Confirm password: " admin_password_confirm
        echo ""
        
        if [ "$admin_password" != "$admin_password_confirm" ]; then
            print_error "Passwords do not match"
            continue
        fi
        
        break
    done
    
    # Get display name (optional)
    read -p "Display name (optional): " display_name
    
    echo ""
    print_status "Creating Super Admin account..."
    
    if create_admin_user "$admin_email" "$admin_password" "$display_name"; then
        echo ""
        echo -e "${GREEN}╔════════════════════════════════════════════════════╗${NC}"
        echo -e "${GREEN}║${NC}  ${BOLD}Super Admin account created successfully!${NC}        ${GREEN}║${NC}"
        echo -e "${GREEN}╚════════════════════════════════════════════════════╝${NC}"
        echo ""
        echo "  Email: $admin_email"
        echo "  Role:  Super Admin"
        echo ""
        echo "You can now log in at: http://localhost:4321/login"
        echo ""
    else
        print_error "Failed to create admin account"
        exit 1
    fi
}

main "$@"
