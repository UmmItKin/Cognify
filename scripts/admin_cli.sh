#!/usr/bin/env bash
set -euo pipefail

CONTAINER="${MONGO_CONTAINER:-cognify-db}"
DB_NAME="${MONGODB_DB:-cognify}"

usage() {
  cat <<'EOF'
Usage: scripts/admin_cli.sh <command> [args]

Commands:
  list                     List all users
  find <query>             Search users by email or display name
  stats                    Show user statistics
  set-admin <email>        Grant admin role
  remove-admin <email>     Revoke admin role
  set-super <email>        Grant super admin role
  remove-super <email>     Revoke super admin role
  delete <email> [--force] Delete a user
EOF
  exit 1
}

run_mongo() {
  local js="$1"
  shift
  if command -v mongosh >/dev/null 2>&1 && [[ -n "${MONGODB_URI:-}" ]]; then
    env "$@" mongosh --quiet "$MONGODB_URI/$DB_NAME" --eval "$js"
  else
    docker exec -i "$@" "$CONTAINER" mongosh --quiet "$DB_NAME" --eval "$js"
  fi
}

[[ $# -lt 1 ]] && usage
cmd="$1"
shift

case "$cmd" in
  list)
    run_mongo '
      const users = db.users.find().sort({ created_at: -1 }).toArray();
      if (users.length === 0) {
        print("No users found.");
      } else {
        for (const u of users) {
          const role = u.is_super_admin ? "Super Admin" : (u.is_admin ? "Admin" : "User");
          print(`${u.email}\t${u.display_name || "-"}\t${role}\t${u.created_at || "-"}`);
        }
      }
    '
    ;;

  find)
    [[ $# -lt 1 ]] && usage
    run_mongo '
      const q = process.env.ADMIN_QUERY;
      const re = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      const users = db.users.find({ $or: [{ email: re }, { display_name: re }] }).sort({ created_at: -1 }).toArray();
      if (users.length === 0) {
        print(`No users matching "${q}".`);
      } else {
        for (const u of users) {
          const role = u.is_super_admin ? "Super Admin" : (u.is_admin ? "Admin" : "User");
          print(`${u.email}\t${u.display_name || "-"}\t${role}`);
        }
      }
    ' -e "ADMIN_QUERY=$1"
    ;;

  stats)
    run_mongo '
      const now = new Date();
      const startOfDay = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
      const day = startOfDay.getUTCDay() || 7;
      const startOfWeek = new Date(startOfDay.getTime() - (day - 1) * 86400000);
      print(`Total Users:          ${db.users.countDocuments({})}`);
      print(`Super Admins:         ${db.users.countDocuments({ is_super_admin: true })}`);
      print(`Admins:               ${db.users.countDocuments({ is_admin: true, is_super_admin: { $ne: true } })}`);
      print(`Registered Today:     ${db.users.countDocuments({ created_at: { $gte: startOfDay } })}`);
      print(`Registered This Week: ${db.users.countDocuments({ created_at: { $gte: startOfWeek } })}`);
    '
    ;;

  set-admin|remove-admin)
    [[ $# -lt 1 ]] && usage
    is_admin="true"
    [[ "$cmd" == "remove-admin" ]] && is_admin="false"
    run_mongo '
      const email = process.env.ADMIN_EMAIL;
      const val = process.env.ADMIN_VAL === "true";
      const u = db.users.findOne({ email });
      if (!u) { print(`User not found: ${email}`); quit(1); }
      if (!val && u.is_super_admin) { print("Cannot remove admin from a Super Admin. Use remove-super first."); quit(1); }
      db.users.updateOne({ _id: u._id }, { $set: { is_admin: val, updated_at: new Date() } });
      print(`Admin ${val ? "granted" : "revoked"} for ${email}`);
    ' -e "ADMIN_EMAIL=$1" -e "ADMIN_VAL=$is_admin"
    ;;

  set-super|remove-super)
    [[ $# -lt 1 ]] && usage
    is_super="true"
    [[ "$cmd" == "remove-super" ]] && is_super="false"
    run_mongo '
      const email = process.env.ADMIN_EMAIL;
      const val = process.env.ADMIN_VAL === "true";
      const u = db.users.findOne({ email });
      if (!u) { print(`User not found: ${email}`); quit(1); }
      const set = { is_super_admin: val, updated_at: new Date() };
      if (val) set.is_admin = true;
      db.users.updateOne({ _id: u._id }, { $set: set });
      print(`Super Admin ${val ? "granted" : "revoked"} for ${email}`);
    ' -e "ADMIN_EMAIL=$1" -e "ADMIN_VAL=$is_super"
    ;;

  delete)
    [[ $# -lt 1 ]] && usage
    email="$1"
    force="${2:-}"
    if [[ "$force" != "--force" ]]; then
      read -r -p "Type 'DELETE' to remove $email: " confirm
      if [[ "$confirm" != "DELETE" ]]; then
        echo "Aborted."
        exit 0
      fi
    fi
    run_mongo '
      const email = process.env.ADMIN_EMAIL;
      const u = db.users.findOne({ email });
      if (!u) { print(`User not found: ${email}`); quit(1); }
      db.invite_code_usage.deleteMany({ user_id: u._id });
      db.users.deleteOne({ _id: u._id });
      print(`Deleted user ${email}`);
    ' -e "ADMIN_EMAIL=$email"
    ;;

  *)
    usage
    ;;
esac
