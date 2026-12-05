"""Create an admin account or promote an existing one. Run on the server; there is no web path to become an admin.

  python -m app.create_admin <username>              promote an existing account
  python -m app.create_admin <username> --create     create it (asks for a full name and a password)
  python -m app.create_admin <username> --demote     back to a normal account
  python -m app.create_admin <username> --set-password   ask for a new password and save it (also activates a pending account)
"""
import argparse
import getpass
import re
import sys

from sqlalchemy import text

from .db import engine
from .security import hash_password


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("username")
    parser.add_argument("--create", action="store_true")
    parser.add_argument("--demote", action="store_true")
    parser.add_argument("--set-password", action="store_true")
    args = parser.parse_args()
    username = args.username.strip().lower()
    if not re.fullmatch(r"[a-z0-9_.]{3,32}", username):
        print("username: 3-32 chars of a-z 0-9 _ .")
        return 2
    with engine.begin() as conn:
        exists = conn.execute(text("select 1 from core.users where username = :u"), {"u": username}).first()
        if args.create:
            if exists:
                print("that username already exists; run without --create to promote it")
                return 1
            name = input("Full name: ").strip()
            password = getpass.getpass("Password (min 12 chars): ")
            if len(name) < 2 or len(password) < 12:
                print("name or password too short")
                return 2
            conn.execute(text("insert into core.users (full_name, username, password_hash, status, role) "
                              "values (:n, :u, :h, 'active', 'admin')"),
                         {"n": name, "u": username, "h": hash_password(password)})
            print(f"created admin {username}")
            return 0
        if not exists:
            print("no such account")
            return 1
        if args.set_password:
            password = getpass.getpass("New password (min 12 chars): ")
            if len(password) < 12 or password != getpass.getpass("Repeat it: "):
                print("too short, or the two entries differ")
                return 2
            conn.execute(text("update core.users set password_hash = :h, status = case when status = 'pending' then 'active' else status end "
                              "where username = :u"), {"h": hash_password(password), "u": username})
            print(f"password changed for {username}")
            return 0
        conn.execute(text("update core.users set role = :r where username = :u"),
                     {"r": "user" if args.demote else "admin", "u": username})
        print(f"{username} is now {'a normal user' if args.demote else 'an admin'}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
