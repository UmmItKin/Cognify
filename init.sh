#!/bin/bash
#
# Initial setup script for LK AI
# Run this once after first docker-compose up to create admin account and invite code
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
DB_HOST="${DB_HOST:-localhost}"
DB_PORT="${DB_PORT:-5432}"
DB_NAME="${DB_NAME:-humanizeai}"
DB_USER="${DB_USER:-humanize}"
DB_PASS="${DB_PASS:-humanize_secret}"

print_header() {
    echo ""
    echo -e "${CYAN}╔══════════════════════════════════════════════════════════════╗${NC}"
    echo -e "${CYAN}║${NC}            ${BOLD}LK AI - Initial Setup Wizard${NC}                     ${CYAN}║${NC}"
    echo -e "${CYAN}╚══════════════════════════════════════════════════════════════╝${NC}"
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

# Check if required tools are installed
check_dependencies() {
    print_status "Checking dependencies..."
    
    if ! command -v docker &> /dev/null; then
        print_error "Docker is not installed"
        exit 1
    fi
    
    if ! command -v psql &> /dev/null; then
        print_warning "psql not found. Will use docker exec instead."
        USE_DOCKER_PSQL=true
    else
        USE_DOCKER_PSQL=false
    fi
    
    print_success "Dependencies OK"
}

# Execute SQL command
run_sql() {
    local sql="$1"
    if [ "$USE_DOCKER_PSQL" = true ]; then
        docker exec -i humanizeai-db psql -U "$DB_USER" -d "$DB_NAME" -t -c "$sql" 2>/dev/null
    else
        PGPASSWORD="$DB_PASS" psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$DB_NAME" -t -c "$sql" 2>/dev/null
    fi
}

# Wait for database to be ready
wait_for_db() {
    print_status "Waiting for database to be ready..."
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
    print_status "Make sure to run: docker compose --profile dev up -d"
    exit 1
}

# Check if any users exist
check_existing_users() {
    local count=$(run_sql "SELECT COUNT(*) FROM users" | tr -d ' ')
    echo "$count"
}

# Check if any invite codes exist
check_existing_invite_codes() {
    local count=$(run_sql "SELECT COUNT(*) FROM invite_codes" | tr -d ' ')
    echo "$count"
}

# Generate a random invite code
generate_invite_code() {
    # Generate 8 character random code
    cat /dev/urandom | tr -dc 'A-Z0-9' | fold -w 8 | head -n 1
}

# Create invite code in database
create_invite_code() {
    local code="$1"
    local description="$2"
    
    # Hash the code using bcrypt (we'll use a simple approach here)
    # The Go backend uses bcrypt, but for shell script we'll insert a placeholder
    # that the application can recognize, or use the default WELCOME2025
    
    # Actually, looking at the migration, it creates a default code on startup
    # Let's just create one with the code visible for initial setup
    
    # For simplicity, we'll call the Go API or use a Python helper
    # But since we need bcrypt, let's check if Python is available
    
    if command -v python3 &> /dev/null; then
        python3 -c "
import bcrypt
import sys
code = sys.argv[1]
hashed = bcrypt.hashpw(code.encode(), bcrypt.gensalt()).decode()
print(hashed)
" "$code" 2>/dev/null
    else
        print_warning "Python3 not available for bcrypt hashing"
        return 1
    fi
}

# Create initial admin user
create_admin_user() {
    local email="$1"
    local password="$2"
    local display_name="$3"
    
    # Hash password with bcrypt using Python
    if ! command -v python3 &> /dev/null; then
        print_error "Python3 is required to hash passwords"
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
    
    local password_hash=$(python3 -c "
import bcrypt
import sys
password = sys.argv[1]
hashed = bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()
print(hashed)
" "$password")
    
    # Insert user with admin privileges
    run_sql "INSERT INTO users (email, password_hash, display_name, is_admin, is_super_admin, created_at, updated_at) 
             VALUES ('$email', '$password_hash', '$display_name', true, true, NOW(), NOW())
             ON CONFLICT (email) DO UPDATE SET 
                is_admin = true, 
                is_super_admin = true, 
                updated_at = NOW()
             RETURNING id" > /dev/null
    
    return $?
}

# Create invite code directly in DB
create_invite_code_db() {
    local code="$1"
    local description="$2"
    local hint="${code:0:3}***"
    
    # Hash the code
    local code_hash=$(python3 -c "
import bcrypt
import sys
code = sys.argv[1]
hashed = bcrypt.hashpw(code.encode(), bcrypt.gensalt()).decode()
print(hashed)
" "$code")
    
    run_sql "INSERT INTO invite_codes (code_hash, code_hint, description, max_uses, is_active, created_at, updated_at)
             VALUES ('$code_hash', '$hint', '$description', 0, true, NOW(), NOW())
             ON CONFLICT DO NOTHING
             RETURNING id" > /dev/null
    
    return $?
}

# Main setup flow
main() {
    print_header
    check_dependencies
    
    # Check if services are running
    if ! docker ps | grep -q "humanizeai-db"; then
        print_warning "Database container is not running"
        echo ""
        read -p "Would you like to start all services now? (y/n): " start_services
        if [[ "$start_services" =~ ^[Yy]$ ]]; then
            print_status "Starting services..."
            docker compose --profile dev up -d
            sleep 3
        else
            print_error "Please start services first: docker compose --profile dev up -d"
            exit 1
        fi
    fi
    
    wait_for_db
    
    echo ""
    echo -e "${BOLD}Step 1: Admin Account Setup${NC}"
    echo "─────────────────────────────────────────"
    
    # Check existing users
    local user_count=$(check_existing_users)
    if [ "$user_count" -gt 0 ]; then
        print_warning "Found $user_count existing user(s)"
        read -p "Do you want to create another admin account? (y/n): " create_admin
        if [[ ! "$create_admin" =~ ^[Yy]$ ]]; then
            echo "Skipping admin creation."
            create_admin="n"
        fi
    else
        create_admin="y"
    fi
    
    if [[ "$create_admin" =~ ^[Yy]$ ]]; then
        echo ""
        read -p "Admin email: " admin_email
        read -s -p "Admin password: " admin_password
        echo ""
        read -s -p "Confirm password: " admin_password_confirm
        echo ""
        
        if [ "$admin_password" != "$admin_password_confirm" ]; then
            print_error "Passwords do not match"
            exit 1
        fi
        
        if [ ${#admin_password} -lt 8 ]; then
            print_error "Password must be at least 8 characters"
            exit 1
        fi
        
        read -p "Display name (optional, press Enter to skip): " display_name
        
        print_status "Creating admin account..."
        if create_admin_user "$admin_email" "$admin_password" "$display_name"; then
            print_success "Admin account created: $admin_email"
        else
            print_error "Failed to create admin account"
            exit 1
        fi
    fi
    
    echo ""
    echo -e "${BOLD}Step 2: Invite Code Setup${NC}"
    echo "─────────────────────────────────────────"
    
    # Check existing invite codes
    local code_count=$(check_existing_invite_codes)
    if [ "$code_count" -gt 0 ]; then
        print_warning "Found $code_count existing invite code(s)"
        read -p "Do you want to create another invite code? (y/n): " create_code
    else
        print_status "No invite codes found. Creating one is required for new user registration."
        create_code="y"
    fi
    
    if [[ "$create_code" =~ ^[Yy]$ ]]; then
        echo ""
        local default_code=$(generate_invite_code)
        read -p "Enter invite code (or press Enter for random: $default_code): " custom_code
        
        if [ -z "$custom_code" ]; then
            invite_code="$default_code"
        else
            invite_code="$custom_code"
        fi
        
        read -p "Description (optional): " code_description
        if [ -z "$code_description" ]; then
            code_description="Initial setup invite code"
        fi
        
        print_status "Creating invite code..."
        if create_invite_code_db "$invite_code" "$code_description"; then
            print_success "Invite code created!"
            echo ""
            echo -e "  ${BOLD}${GREEN}╔════════════════════════════════════════╗${NC}"
            echo -e "  ${BOLD}${GREEN}║${NC}  Your invite code: ${BOLD}${CYAN}$invite_code${NC}        ${BOLD}${GREEN}║${NC}"
            echo -e "  ${BOLD}${GREEN}╚════════════════════════════════════════╝${NC}"
            echo ""
            echo -e "  ${YELLOW}⚠ Save this code! It cannot be recovered.${NC}"
        else
            print_error "Failed to create invite code"
        fi
    fi
    
    echo ""
    echo -e "${BOLD}Setup Complete!${NC}"
    echo "─────────────────────────────────────────"
    echo ""
    echo "Next steps:"
    echo "  1. Open http://localhost:4321 in your browser"
    echo "  2. Click 'Sign Up' and use the invite code"
    echo "  3. Or log in with your admin account"
    echo ""
    echo "Useful commands:"
    echo "  ./restart.sh          - Restart all services"
    echo "  ./restart.sh --fresh  - Full rebuild"
    echo "  docker compose --profile dev logs -f  - View logs"
    echo ""
    print_success "LK AI is ready to use!"
}

# Run main
main "$@"
