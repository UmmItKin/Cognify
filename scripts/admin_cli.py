#!/usr/bin/env python3
"""
LK AI Admin CLI Tool

This script provides command-line administration for the LK AI platform.
It connects directly to the PostgreSQL database to manage users.

Usage:
    python admin_cli.py list                  # List all users
    python admin_cli.py set-admin <email>     # Make user an admin
    python admin_cli.py remove-admin <email>  # Remove admin from user
    python admin_cli.py set-super <email>     # Make user a super admin
    python admin_cli.py remove-super <email>  # Remove super admin from user
    python admin_cli.py stats                 # Show platform statistics
    python admin_cli.py delete <email>        # Delete a user (with confirmation)

Requirements:
    pip install psycopg2-binary rich

Environment:
    DATABASE_URL - PostgreSQL connection string
    Or use default: postgres://humanize:humanize_secret@localhost:5432/humanizeai
"""

import os
import sys
import argparse
from datetime import datetime

try:
    import psycopg2
    from psycopg2.extras import RealDictCursor
except ImportError:
    print("Error: psycopg2 not installed. Run: pip install psycopg2-binary")
    sys.exit(1)

try:
    from rich.console import Console
    from rich.table import Table
    from rich.panel import Panel
    from rich import box
except ImportError:
    print("Error: rich not installed. Run: pip install rich")
    sys.exit(1)

# Default database URL
DEFAULT_DB_URL = "postgres://humanize:humanize_secret@localhost:5432/humanizeai"

console = Console()


def get_db_connection():
    """Create database connection."""
    db_url = os.environ.get("DATABASE_URL", DEFAULT_DB_URL)
    try:
        conn = psycopg2.connect(db_url)
        return conn
    except psycopg2.Error as e:
        console.print(f"[red]Database connection failed:[/red] {e}")
        sys.exit(1)


def list_users():
    """List all users with their details."""
    conn = get_db_connection()
    cur = conn.cursor(cursor_factory=RealDictCursor)
    
    cur.execute("""
        SELECT 
            u.id,
            u.email,
            COALESCE(u.display_name, '') as display_name,
            COALESCE(u.is_admin, false) as is_admin,
            COALESCE(u.is_super_admin, false) as is_super_admin,
            u.created_at,
            COUNT(DISTINCT fs.id) as flashcard_sets,
            COALESCE(SUM(fs.total_cards), 0) as total_cards
        FROM users u
        LEFT JOIN flashcard_sets fs ON fs.user_id = u.id
        GROUP BY u.id
        ORDER BY u.created_at DESC
    """)
    
    users = cur.fetchall()
    cur.close()
    conn.close()
    
    if not users:
        console.print("[yellow]No users found.[/yellow]")
        return
    
    table = Table(title="All Users", box=box.ROUNDED)
    table.add_column("Email", style="cyan")
    table.add_column("Display Name", style="white")
    table.add_column("Role", style="magenta", justify="center")
    table.add_column("Sets", justify="right")
    table.add_column("Cards", justify="right")
    table.add_column("Created", style="dim")
    
    for user in users:
        if user["is_super_admin"]:
            role = "[bold yellow]★ Super[/bold yellow]"
        elif user["is_admin"]:
            role = "[magenta]Admin[/magenta]"
        else:
            role = "-"
        created = user["created_at"].strftime("%Y-%m-%d") if user["created_at"] else "N/A"
        
        table.add_row(
            user["email"],
            user["display_name"] or "-",
            role,
            str(user["flashcard_sets"]),
            str(int(user["total_cards"])),
            created
        )
    
    console.print(table)
    console.print(f"\n[dim]Total: {len(users)} users[/dim]")


def set_admin(email: str, is_admin: bool):
    """Set or remove admin status for a user."""
    conn = get_db_connection()
    cur = conn.cursor(cursor_factory=RealDictCursor)
    
    # Check if user exists
    cur.execute("SELECT id, email, is_admin, COALESCE(is_super_admin, false) as is_super_admin FROM users WHERE email = %s", (email,))
    user = cur.fetchone()
    
    if not user:
        console.print(f"[red]User not found:[/red] {email}")
        cur.close()
        conn.close()
        return False
    
    if user["is_super_admin"]:
        console.print(f"[yellow]User {email} is a Super Admin. Cannot modify via set-admin.[/yellow]")
        cur.close()
        conn.close()
        return False
    
    if user["is_admin"] == is_admin:
        status = "already an admin" if is_admin else "not an admin"
        console.print(f"[yellow]User {email} is {status}.[/yellow]")
        cur.close()
        conn.close()
        return False
    
    # Update admin status
    cur.execute(
        "UPDATE users SET is_admin = %s, updated_at = NOW() WHERE email = %s",
        (is_admin, email)
    )
    conn.commit()
    
    action = "granted admin privileges" if is_admin else "removed from admin"
    console.print(f"[green]✓[/green] User [cyan]{email}[/cyan] has been {action}.")
    
    cur.close()
    conn.close()
    return True


def set_super_admin(email: str, is_super: bool):
    """Set or remove super admin status for a user."""
    conn = get_db_connection()
    cur = conn.cursor(cursor_factory=RealDictCursor)
    
    # Check if user exists
    cur.execute("SELECT id, email, COALESCE(is_super_admin, false) as is_super_admin FROM users WHERE email = %s", (email,))
    user = cur.fetchone()
    
    if not user:
        console.print(f"[red]User not found:[/red] {email}")
        cur.close()
        conn.close()
        return False
    
    if user["is_super_admin"] == is_super:
        status = "already a super admin" if is_super else "not a super admin"
        console.print(f"[yellow]User {email} is {status}.[/yellow]")
        cur.close()
        conn.close()
        return False
    
    # Update super admin status (also set is_admin to true if promoting)
    if is_super:
        cur.execute(
            "UPDATE users SET is_admin = true, is_super_admin = true, updated_at = NOW() WHERE email = %s",
            (email,)
        )
        action = "promoted to [bold yellow]Super Admin[/bold yellow]"
    else:
        cur.execute(
            "UPDATE users SET is_super_admin = false, updated_at = NOW() WHERE email = %s",
            (email,)
        )
        action = "demoted from Super Admin (still Admin)"
    
    conn.commit()
    console.print(f"[green]✓[/green] User [cyan]{email}[/cyan] has been {action}.")
    
    cur.close()
    conn.close()
    return True


def show_stats():
    """Show platform statistics."""
    conn = get_db_connection()
    cur = conn.cursor(cursor_factory=RealDictCursor)
    
    stats = {}
    
    # Total users
    cur.execute("SELECT COUNT(*) as count FROM users")
    stats["total_users"] = cur.fetchone()["count"]
    
    # Super admin users
    cur.execute("SELECT COUNT(*) as count FROM users WHERE is_super_admin = true")
    stats["super_admin_users"] = cur.fetchone()["count"]
    
    # Admin users (not super)
    cur.execute("SELECT COUNT(*) as count FROM users WHERE is_admin = true AND (is_super_admin = false OR is_super_admin IS NULL)")
    stats["admin_users"] = cur.fetchone()["count"]
    
    # Total flashcard sets
    cur.execute("SELECT COUNT(*) as count FROM flashcard_sets")
    stats["flashcard_sets"] = cur.fetchone()["count"]
    
    # Total flashcards
    cur.execute("SELECT COUNT(*) as count FROM flashcards")
    stats["total_cards"] = cur.fetchone()["count"]
    
    # Users today
    cur.execute("SELECT COUNT(*) as count FROM users WHERE created_at >= CURRENT_DATE")
    stats["users_today"] = cur.fetchone()["count"]
    
    # Users this week
    cur.execute("SELECT COUNT(*) as count FROM users WHERE created_at >= DATE_TRUNC('week', CURRENT_DATE)")
    stats["users_this_week"] = cur.fetchone()["count"]
    
    cur.close()
    conn.close()
    
    panel = Panel(
        f"""
[bold]Users[/bold]
  Total: [cyan]{stats['total_users']}[/cyan]
  Super Admins: [bold yellow]{stats['super_admin_users']}[/bold yellow]
  Admins: [magenta]{stats['admin_users']}[/magenta]
  Today: [green]{stats['users_today']}[/green]
  This Week: [yellow]{stats['users_this_week']}[/yellow]

[bold]Content[/bold]
  Flashcard Sets: [cyan]{stats['flashcard_sets']}[/cyan]
  Total Cards: [cyan]{stats['total_cards']}[/cyan]
        """.strip(),
        title="Platform Statistics",
        box=box.ROUNDED
    )
    console.print(panel)


def delete_user(email: str, force: bool = False):
    """Delete a user and all their data."""
    conn = get_db_connection()
    cur = conn.cursor(cursor_factory=RealDictCursor)
    
    # Check if user exists
    cur.execute("""
        SELECT u.id, u.email, u.is_admin,
               COUNT(DISTINCT fs.id) as flashcard_sets
        FROM users u
        LEFT JOIN flashcard_sets fs ON fs.user_id = u.id
        WHERE u.email = %s
        GROUP BY u.id
    """, (email,))
    user = cur.fetchone()
    
    if not user:
        console.print(f"[red]User not found:[/red] {email}")
        cur.close()
        conn.close()
        return False
    
    # Show warning
    console.print(f"\n[yellow]Warning:[/yellow] This will delete user [cyan]{email}[/cyan] and all their data:")
    console.print(f"  - {user['flashcard_sets']} flashcard sets")
    if user["is_admin"]:
        console.print(f"  - [magenta]This user is an admin![/magenta]")
    
    if not force:
        confirm = console.input("\nType 'DELETE' to confirm: ")
        if confirm != "DELETE":
            console.print("[yellow]Cancelled.[/yellow]")
            cur.close()
            conn.close()
            return False
    
    # Delete in order (foreign key constraints)
    user_id = user["id"]
    
    # Delete flashcards
    cur.execute("""
        DELETE FROM flashcards 
        WHERE set_id IN (SELECT id FROM flashcard_sets WHERE user_id = %s)
    """, (user_id,))
    
    # Delete flashcard sets
    cur.execute("DELETE FROM flashcard_sets WHERE user_id = %s", (user_id,))
    
    # Delete invite code usage
    cur.execute("DELETE FROM invite_code_usage WHERE user_id = %s", (user_id,))
    
    # Delete user
    cur.execute("DELETE FROM users WHERE id = %s", (user_id,))
    
    conn.commit()
    console.print(f"[green]✓[/green] User [cyan]{email}[/cyan] has been deleted.")
    
    cur.close()
    conn.close()
    return True


def find_user(query: str):
    """Search for users by email or display name."""
    conn = get_db_connection()
    cur = conn.cursor(cursor_factory=RealDictCursor)
    
    cur.execute("""
        SELECT id, email, display_name, 
               COALESCE(is_admin, false) as is_admin, 
               COALESCE(is_super_admin, false) as is_super_admin,
               created_at
        FROM users
        WHERE email ILIKE %s OR display_name ILIKE %s
        ORDER BY created_at DESC
        LIMIT 20
    """, (f"%{query}%", f"%{query}%"))
    
    users = cur.fetchall()
    cur.close()
    conn.close()
    
    if not users:
        console.print(f"[yellow]No users found matching:[/yellow] {query}")
        return
    
    table = Table(title=f"Search Results for '{query}'", box=box.ROUNDED)
    table.add_column("Email", style="cyan")
    table.add_column("Display Name", style="white")
    table.add_column("Role", style="magenta", justify="center")
    table.add_column("Created", style="dim")
    
    for user in users:
        if user["is_super_admin"]:
            role = "[bold yellow]★ Super[/bold yellow]"
        elif user["is_admin"]:
            role = "[magenta]Admin[/magenta]"
        else:
            role = "-"
        created = user["created_at"].strftime("%Y-%m-%d") if user["created_at"] else "N/A"
        
        table.add_row(
            user["email"],
            user["display_name"] or "-",
            role,
            created
        )
    
    console.print(table)


def main():
    parser = argparse.ArgumentParser(
        description="LK AI Admin CLI Tool",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""
Examples:
  python admin_cli.py list                    # List all users
  python admin_cli.py set-admin user@test.com # Make user an admin
  python admin_cli.py remove-admin user@test.com
  python admin_cli.py set-super user@test.com # Make user a super admin
  python admin_cli.py remove-super user@test.com
  python admin_cli.py stats                   # Show statistics
  python admin_cli.py find john               # Search for users
  python admin_cli.py delete user@test.com    # Delete user (with confirmation)
        """
    )
    
    subparsers = parser.add_subparsers(dest="command", help="Available commands")
    
    # list command
    subparsers.add_parser("list", help="List all users")
    
    # set-admin command
    set_admin_parser = subparsers.add_parser("set-admin", help="Make a user an admin")
    set_admin_parser.add_argument("email", help="User email address")
    
    # remove-admin command
    remove_admin_parser = subparsers.add_parser("remove-admin", help="Remove admin from user")
    remove_admin_parser.add_argument("email", help="User email address")
    
    # set-super command
    set_super_parser = subparsers.add_parser("set-super", help="Make a user a super admin")
    set_super_parser.add_argument("email", help="User email address")
    
    # remove-super command
    remove_super_parser = subparsers.add_parser("remove-super", help="Remove super admin from user")
    remove_super_parser.add_argument("email", help="User email address")
    
    # stats command
    subparsers.add_parser("stats", help="Show platform statistics")
    
    # find command
    find_parser = subparsers.add_parser("find", help="Search for users")
    find_parser.add_argument("query", help="Search query (email or name)")
    
    # delete command
    delete_parser = subparsers.add_parser("delete", help="Delete a user")
    delete_parser.add_argument("email", help="User email address")
    delete_parser.add_argument("-f", "--force", action="store_true", help="Skip confirmation")
    
    args = parser.parse_args()
    
    if not args.command:
        parser.print_help()
        return
    
    console.print(Panel("[bold]LK AI Admin CLI[/bold]", box=box.DOUBLE))
    
    if args.command == "list":
        list_users()
    elif args.command == "set-admin":
        set_admin(args.email, True)
    elif args.command == "remove-admin":
        set_admin(args.email, False)
    elif args.command == "set-super":
        set_super_admin(args.email, True)
    elif args.command == "remove-super":
        set_super_admin(args.email, False)
    elif args.command == "stats":
        show_stats()
    elif args.command == "find":
        find_user(args.query)
    elif args.command == "delete":
        delete_user(args.email, args.force)


if __name__ == "__main__":
    main()
