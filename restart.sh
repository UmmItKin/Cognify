#!/bin/bash
#
# Restart script for LK AI development services
# Usage: ./restart.sh [service...]
#
# Examples:
#   ./restart.sh          # Restart all services
#   ./restart.sh api      # Restart only API server
#   ./restart.sh frontend # Restart only frontend
#   ./restart.sh postgres # Restart only database
#   ./restart.sh api frontend  # Restart multiple services
#

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Service names
SERVICES=("postgres" "api" "frontend")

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

# Check if docker compose is available
check_docker() {
    if ! command -v docker &> /dev/null; then
        print_error "Docker is not installed"
        exit 1
    fi
    
    if ! docker compose version &> /dev/null; then
        print_error "Docker Compose is not available"
        exit 1
    fi
}

# Restart a specific service
restart_service() {
    local service=$1
    print_status "Restarting $service..."
    
    docker compose --profile dev restart "$service"
    
    if [ $? -eq 0 ]; then
        print_success "$service restarted successfully"
    else
        print_error "Failed to restart $service"
        return 1
    fi
}

# Restart all services (stop and start fresh)
restart_all() {
    print_status "Restarting all development services..."
    
    print_status "Stopping services..."
    docker compose --profile dev down
    
    print_status "Starting services..."
    docker compose --profile dev up -d
    
    if [ $? -eq 0 ]; then
        print_success "All services restarted successfully"
        echo ""
        print_status "Service status:"
        docker compose --profile dev ps
    else
        print_error "Failed to restart services"
        return 1
    fi
}

# Stop all services
down_all() {
    print_status "Stopping all development services..."
    docker compose --profile dev down
    
    if [ $? -eq 0 ]; then
        print_success "All services stopped successfully"
    else
        print_error "Failed to stop services"
        return 1
    fi
}

# Rebuild and restart a service
rebuild_service() {
    local service=$1
    local no_cache=$2
    print_status "Rebuilding and restarting $service..."
    
    if [ "$no_cache" = "true" ]; then
        print_status "Using --no-cache (full rebuild)..."
        # Stop container first
        docker compose --profile dev stop "$service" 2>/dev/null || true
        # Remove old image to force full rebuild
        docker rmi "humanizeai-$service" 2>/dev/null || true
        # Build with no cache
        docker compose --profile dev build --no-cache "$service"
        docker compose --profile dev up -d "$service"
    else
        docker compose --profile dev up -d --build "$service"
    fi
    
    if [ $? -eq 0 ]; then
        print_success "$service rebuilt and restarted successfully"
    else
        print_error "Failed to rebuild $service"
        return 1
    fi
}

# Show logs for a service
show_logs() {
    local service=$1
    local lines=${2:-50}
    print_status "Showing last $lines lines of $service logs..."
    docker compose --profile dev logs --tail "$lines" "$service"
}

# Show usage
usage() {
    echo "Usage: $0 [command] [service...]"
    echo ""
    echo "Commands:"
    echo "  (no command)     Restart specified services (or all if none specified)"
    echo "  --rebuild, -r    Rebuild and restart service(s)"
    echo "  --fresh, -f      Full rebuild with --no-cache (use after adding npm packages)"
    echo "  --logs, -l       Show logs for service(s)"
    echo "  --status, -s     Show status of all services"
    echo "  --down           Stop all services"
    echo "  --help, -h       Show this help message"
    echo ""
    echo "Services:"
    echo "  postgres         PostgreSQL database"
    echo "  api              Go API server (port 8081)"
    echo "  frontend         Astro frontend (port 4321)"
    echo "  all              All services"
    echo ""
    echo "Examples:"
    echo "  $0                    # Restart all services"
    echo "  $0 api                # Restart only API"
    echo "  $0 api frontend       # Restart API and frontend"
    echo "  $0 -r api             # Rebuild and restart API"
    echo "  $0 -f frontend        # Full rebuild frontend (after bun add)"
    echo "  $0 -l api             # Show API logs"
    echo "  $0 -s                 # Show status"
    echo "  $0 --down             # Stop all services"
}

# Main
main() {
    check_docker
    
    # Parse arguments
    local command="restart"
    local services=()
    
    while [[ $# -gt 0 ]]; do
        case $1 in
            --rebuild|-r)
                command="rebuild"
                shift
                ;;
            --fresh|-f)
                command="fresh"
                shift
                ;;
            --logs|-l)
                command="logs"
                shift
                ;;
            --status|-s)
                command="status"
                shift
                ;;
            --down)
                command="down"
                shift
                ;;
            --help|-h)
                usage
                exit 0
                ;;
            postgres|api|frontend)
                services+=("$1")
                shift
                ;;
            all)
                services=("${SERVICES[@]}")
                shift
                ;;
            *)
                print_error "Unknown option or service: $1"
                usage
                exit 1
                ;;
        esac
    done
    
    # Execute command
    case $command in
        restart)
            if [ ${#services[@]} -eq 0 ]; then
                restart_all
            else
                for service in "${services[@]}"; do
                    restart_service "$service"
                done
            fi
            ;;
        rebuild)
            if [ ${#services[@]} -eq 0 ]; then
                print_error "Please specify service(s) to rebuild"
                exit 1
            fi
            for service in "${services[@]}"; do
                rebuild_service "$service" "false"
            done
            ;;
        fresh)
            if [ ${#services[@]} -eq 0 ]; then
                print_error "Please specify service(s) for fresh rebuild"
                exit 1
            fi
            for service in "${services[@]}"; do
                rebuild_service "$service" "true"
            done
            ;;
        logs)
            if [ ${#services[@]} -eq 0 ]; then
                docker compose --profile dev logs -f --tail 100
            else
                for service in "${services[@]}"; do
                    show_logs "$service"
                done
            fi
            ;;
        status)
            docker compose --profile dev ps
            ;;
        down)
            down_all
            ;;
    esac
}

main "$@"
