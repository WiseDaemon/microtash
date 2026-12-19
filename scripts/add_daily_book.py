#!/usr/bin/env python3
"""
Daily Book Ingestion CLI Script
Usage:
    python scripts/add_daily_book.py           # Adds today's book if not already added
    python scripts/add_daily_book.py --force   # Adds the next seminal book immediately
    python scripts/add_daily_book.py --status  # Checks current daily book status
"""
import sys
import argparse
from pathlib import Path

# Setup project root path
PROJECT_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(PROJECT_DIR))

from app import database
from app.daily_scheduler import add_daily_book, get_daily_status

def main():
    parser = argparse.ArgumentParser(description="Microstash Daily Book Ingestion CLI")
    parser.add_argument("--force", action="store_true", help="Force addition of the next seminal book even if already added today")
    parser.add_argument("--count", type=int, default=1, help="Number of queued drops in this run (default: 1)")
    parser.add_argument("--max-cards", type=int, default=0, help="Maximum cards to add per drop (0 = all cards in book, 1 = strictly 1 card)")
    parser.add_argument("--status", action="store_true", help="Display current status of daily books on the platform")
    args = parser.parse_args()

    print("=" * 68)
    print("  📚 MICROSTASH — Automated Daily Book Ingestion 📚")
    print("=" * 68)

    status = get_daily_status()
    if args.status:
        print(f"  • Date:                     {status['today']}")
        print(f"  • Book Added Today:         {'YES' if status['already_added_today'] else 'NO'}")
        if status['today_book']:
            print(f"  • Today's Active Book:      \"{status['today_book']['book_title']}\" by {status['today_book']['author']}")
        print(f"  • Total Books on Platform:  {status['total_books_on_platform']}")
        print(f"  • Curated Backlog In Queue: {status['curated_queue_remaining']}")
        print(f"  • Next Book in Line:        {status['next_upcoming_book'] or 'None (All Curated Books Added)'}")
        print("=" * 68)
        return

    print(f"[*] Processing daily book drop for {status['today']} (count={args.count})...")
    drop_count = max(1, args.count)
    added_any = False
    for idx in range(drop_count):
        force_flag = args.force or (idx > 0)
        added, msg, data = add_daily_book(force=force_flag, max_cards=args.max_cards)
        if added:
            added_any = True
            book_info = data["book"] if "book" in data else data
            print(f"\n[SUCCESS] New book unlocked (#{idx + 1}): {book_info.get('title')} by {book_info.get('author')} ({book_info.get('ideas_count', 0)} models)")
        else:
            print(f"\n[INFO] {msg}")
            break

    if added_any:
        try:
            from scripts.backfill_content_completeness import backfill_database
            backfill_database()
        except Exception as e:
            print(f"[WARN] Post-drop backfill skipped: {e}")
        try:
            from scripts.audit_and_fix_images import fix_missing_and_audit
            fix_missing_and_audit()
        except Exception as e:
            print(f"[WARN] Post-drop image audit skipped: {e}")

    print("=" * 68)

if __name__ == "__main__":
    main()
