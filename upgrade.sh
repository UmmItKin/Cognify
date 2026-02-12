#!/usr/bin/env bash
#
# Upgrade script for Cognify dependencies
# Usage: ./upgrade.sh [target...]
#
# Upgrades bun (frontend) and Go (backend) dependencies
# to their latest compatible versions.
#
# Examples:
#   ./upgrade.sh          # Upgrade both client and server
#   ./upgrade.sh client   # Upgrade bun packages only
#   ./upgrade.sh server   # Upgrade Go modules only
#

# colors
red='\033[0;31m'
green='\033[0;32m'
yellow='\033[1;33m'
blue='\033[0;34m'
nc='\033[0m'

log_info() {
	echo -e "${blue}[INFO]${nc} $1"
}

log_ok() {
	echo -e "${green}[OK]${nc} $1"
}

log_warn() {
	echo -e "${yellow}[WARN]${nc} $1"
}

log_err() {
	echo -e "${red}[ERROR]${nc} $1"
}

usage() {
	cat <<'EOF'
Usage: ./upgrade.sh [options] [target...]

Targets:
  client    Upgrade bun (frontend) dependencies
  server    Upgrade Go (backend) modules
  (none)    Upgrade both client and server

Options:
  -n, --dry-run    Show what would be upgraded
  -h, --help       Show this help message

Examples:
  ./upgrade.sh              # Upgrade everything
  ./upgrade.sh client       # Frontend only
  ./upgrade.sh server       # Backend only
  ./upgrade.sh -n           # Dry run for both
  ./upgrade.sh -n client    # Dry run for frontend
EOF
}

# check that a command exists
require_cmd() {
	local cmd=$1
	if ! command -v "$cmd" &>/dev/null; then
		log_err "$cmd is not installed"
		return 1
	fi
}

# upgrade bun/frontend dependencies
upgrade_client() {
	local dry_run=$1

	log_info 'Upgrading client (bun) dependencies...'

	require_cmd bun || return 1

	if [[ ! -f package.json ]]; then
		log_err 'package.json not found in project root'
		return 1
	fi

	if [[ $dry_run = true ]]; then
		log_info 'Dry run: checking for outdated packages...'
		bun outdated
		return $?
	fi

	log_info 'Updating packages...'
	if bun update; then
		log_ok 'bun packages updated'
	else
		log_err 'bun update failed'
		return 1
	fi

	log_info 'Verifying build...'
	if bun run build; then
		log_ok 'Client build passed'
	else
		log_err 'Client build failed after upgrade'
		return 1
	fi

	log_ok 'Client upgrade complete'
}

# upgrade go/backend modules
# runs go commands in a subshell to avoid cd side effects
upgrade_server() {
	local dry_run=$1

	log_info 'Upgrading server (Go) modules...'

	require_cmd go || return 1

	if [[ ! -d server ]]; then
		log_err 'server/ directory not found'
		return 1
	fi

	(
		cd server || exit 1

		if [[ $dry_run = true ]]; then
			log_info 'Dry run: listing available updates...'
			go list -u -m all 2>/dev/null \
				| grep -F '['
			exit 0
		fi

		log_info 'Updating modules...'
		if ! go get -u ./...; then
			log_err 'go get -u failed'
			exit 1
		fi
		log_ok 'Go modules updated'

		log_info 'Tidying go.mod...'
		if ! go mod tidy; then
			log_err 'go mod tidy failed'
			exit 1
		fi
		log_ok 'go.mod tidied'

		log_info 'Verifying build...'
		if ! go build ./...; then
			log_err 'Server build failed after upgrade'
			exit 1
		fi
		log_ok 'Server build passed'
	) || return 1

	log_ok 'Server upgrade complete'
}

main() {
	local dry_run=false
	local targets=()

	while [[ $# -gt 0 ]]; do
		case $1 in
			-n|--dry-run)
				dry_run=true
				shift
				;;
			-h|--help)
				usage
				exit 0
				;;
			client|server)
				targets+=("$1")
				shift
				;;
			*)
				log_err "Unknown argument: $1"
				usage
				exit 1
				;;
		esac
	done

	# default to both targets
	if [[ ${#targets[@]} -eq 0 ]]; then
		targets=(client server)
	fi

	local failed=0

	for target in "${targets[@]}"; do
		case $target in
			client)
				upgrade_client "$dry_run" || ((failed++))
				;;
			server)
				upgrade_server "$dry_run" || ((failed++))
				;;
		esac
		echo
	done

	if ((failed > 0)); then
		log_err "$failed target(s) failed"
		return 1
	fi

	log_ok 'All upgrades complete'
}

main "$@"
