import json
import re
import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
HTML_PATH = ROOT / "TCS NQT Prime plan_ 17 Nov to 31 Jan (1).html"
OUT_DIR = ROOT / "src" / "data"
OUT_DIR.mkdir(parents=True, exist_ok=True)

html = HTML_PATH.read_text(encoding="utf-8")
match = re.search(r"const DATA=(\{.*?\});", html, re.S)
if not match:
    raise RuntimeError("Could not find DATA object in source HTML")

data = json.loads(match.group(1))

# 1. Programmatically compute the 75 productive study dates
# Day 1 = 2026-11-28, Break = 2026-12-03..2026-12-09, Day 5 = 2026-12-02, Day 6 = 2026-12-10, Day 75 = 2027-02-17
BREAK_DATES = [datetime.date(2026, 12, d).isoformat() for d in range(3, 10)]
break_set = set(BREAK_DATES)

productive_dates = []
cursor = datetime.date(2026, 11, 28)
while len(productive_dates) < 75:
    iso = cursor.isoformat()
    if iso not in break_set:
        productive_dates.append(iso)
    cursor += datetime.timedelta(days=1)

assert productive_dates[0] == "2026-11-28", productive_dates[0]
assert productive_dates[4] == "2026-12-02", productive_dates[4]
assert productive_dates[5] == "2026-12-10", productive_dates[5]
assert productive_dates[74] == "2027-02-17", productive_dates[74]

def is_aptitude_item(code: str, text: str) -> bool:
    if code in ("a1", "a2", "s1"):
        return True
    if code == "r" and text.startswith("Verbal habit:"):
        return True
    if code in ("m1", "m2", "m3") and any(
        text.startswith(p)
        for p in (
            "Aptitude:",
            "Apna Aptitude",
            "Verbal:",
            "Reasoning:",
            "Quant and reasoning:",
            "Formula sheet, idioms",
            "Revise formulas and the verbal list",
        )
    ):
        return True
    return False

def classify_task_type(code: str, text: str) -> str:
    lower = text.lower()
    if code == "d1":
        return "video_lesson"
    if code == "d2":
        if lower.startswith("nqt style"):
            return "nqt_program"
        return "coding_practice"
    if code == "r":
        return "revision"
    if code in ("s2", "s3", "s4"):
        return "coding_practice" if code == "s2" else "revision"
    if code in ("m1", "m2", "m3"):
        if "coding" in lower or "re-code" in lower or "lc " in lower or "re-solve" in lower:
            return "coding_practice"
        if "full paper" in lower or "analyse" in lower or "error log" in lower:
            return "revision"
        return "revision"
    return "coding_practice"

def estimate_minutes(code: str, text: str, task_type: str) -> int:
    # Extract explicit hours like (1.4h) or minutes like 20 minutes
    h_matches = re.findall(r"\((\d+(?:\.\d+)?)h\)", text)
    if h_matches:
        return int(round(sum(float(x) for x in h_matches) * 60))
    m_match = re.search(r"(\d+)\s*minutes", text.lower())
    if m_match:
        if "each" in text.lower():
            return int(m_match.group(1)) * 2
        return int(m_match.group(1))
    if task_type == "video_lesson":
        return 45
    if task_type == "nqt_program":
        return 20
    if task_type == "revision":
        return 25
    return 30

def infer_topic(day_title: str, text: str) -> str:
    t = (day_title + " " + text).lower()
    if "dynamic programming" in t or "dp " in t or "knapsack" in t or "lcs" in t or "lis" in t or "catalan" in t or "grid dp" in t or "stock dp" in t or "matrix chain" in t:
        return "Dynamic Programming"
    if "graph" in t or "bfs" in t or "dfs" in t or "dijkstra" in t or "topological" in t:
        return "Graphs"
    if "binary search tree" in t or "bst" in t:
        return "Binary Search Trees"
    if "binary tree" in t or "tree" in t:
        return "Binary Trees"
    if "heap" in t or "priorityqueue" in t:
        return "Heaps"
    if "trie" in t:
        return "Tries"
    if "greedy" in t:
        return "Greedy"
    if "stack" in t or "queue" in t or "monotonic" in t:
        return "Stacks & Queues"
    if "linked list" in t or " ll " in t:
        return "Linked Lists"
    if "backtracking" in t:
        return "Backtracking"
    if "divide and conquer" in t:
        return "Divide & Conquer"
    if "recursion" in t:
        return "Recursion"
    if "binary search" in t:
        return "Binary Search"
    if "hashing" in t or "hashmap" in t:
        return "Hashing"
    if "string" in t:
        return "Strings"
    if "two pointers" in t or "sliding window" in t:
        return "Two Pointers & Sliding Window"
    if "sorting" in t or "2d array" in t or "matrix" in t:
        return "Sorting & 2D Arrays"
    if "array" in t or "prefix sum" in t:
        return "Arrays"
    if "bit manipulation" in t:
        return "Bit Manipulation"
    if "pattern" in t or "function" in t or "math" in t or "java" in t:
        return "Java & Basic Maths"
    return "Mixed Revision & Mocks"

LC_PATTERN = re.compile(r"LC\s*(\d+)")

archived_aptitude = []
raw_active_days = []
problems_map = {}

# Pre-seeded 11 AI-assisted LeetCode problems specified by user
PRESEEDED_AI_PROBLEMS = {
    7: ("Reverse Integer", "M", "Java & Basic Maths"),
    9: ("Palindrome Number", "E", "Java & Basic Maths"),
    1281: ("Subtract the Product and Sum of Digits of an Integer", "E", "Java & Basic Maths"),
    2520: ("Count the Digits That Divide a Number", "E", "Java & Basic Maths"),
    412: ("Fizz Buzz", "E", "Java & Basic Maths"),
    509: ("Fibonacci Number", "E", "Recursion"),
    326: ("Power of Three", "E", "Recursion"),
    118: ("Pascal's Triangle", "E", "Arrays"),
    119: ("Pascal's Triangle II", "E", "Arrays"),
    1572: ("Matrix Diagonal Sum", "E", "Sorting & 2D Arrays"),
    1295: ("Find Numbers with Even Number of Digits", "E", "Arrays"),
}

for idx, day in enumerate(data["days"]):
    day_num = day["n"]
    orig_date = day["date"]
    new_date = productive_dates[idx]
    active_items = []
    apt_items = []
    for item_idx, item in enumerate(day["items"]):
        code = item[0]
        text = item[1]
        diff = item[2] if len(item) > 2 else None
        if is_aptitude_item(code, text):
            apt_items.append({
                "originalDayNumber": day_num,
                "originalDate": orig_date,
                "originalItemIndex": item_idx,
                "categoryCode": code,
                "text": text,
            })
        else:
            task_type = classify_task_type(code, text)
            lc_ids = [int(n) for n in LC_PATTERN.findall(text)]
            topic = infer_topic(day["title"], text)
            # Detect source reference
            source_ref = None
            if "Sigma 9.0" in text:
                source_ref = "Sigma 9.0"
            elif "Striver" in text:
                source_ref = "Striver A2Z"
            elif "Apna D" in text:
                m_apna = re.search(r"Apna D\d+", text)
                source_ref = m_apna.group(0) if m_apna else "Apna DSA Sheet"
            elif "DP sheet" in text:
                source_ref = "Apna DP Sheet"
            elif "NQT style" in text:
                source_ref = "TCS NQT Full Program"

            active_items.append({
                "id": f"d{day_num}-i{item_idx}",
                "originalDayNumber": day_num,
                "originalDate": orig_date,
                "originalItemIndex": item_idx,
                "currentDayNumber": day_num,
                "currentDate": new_date,
                "isRescheduled": False,
                "rescheduleReason": None,
                "categoryCode": code,
                "taskType": task_type,
                "title": text,
                "difficulty": diff,
                "topic": topic,
                "phase": day["phase"],
                "leetcodeNumbers": lc_ids,
                "sourceRef": source_ref,
                "estimatedMinutes": estimate_minutes(code, text, task_type),
                "isLegacySeededStar": f"{idx}:{item_idx}" in data.get("seed", []),
            })

            # Register primary LeetCode problem if this is a coding problem item
            if code == "d2" and not text.lower().startswith("nqt style") and len(lc_ids) == 1:
                lc_num = lc_ids[0]
                clean_title = re.sub(r"^(?:Apna D\d+:\s*|DP sheet:\s*)", "", text)
                clean_title = re.sub(r"\s*[–-]\s*(?:GFG.*|LC\s*\d+)$", "", clean_title).strip()
                if lc_num not in problems_map:
                    problems_map[lc_num] = {
                        "leetcodeNumber": lc_num,
                        "title": clean_title,
                        "difficulty": diff or "M",
                        "topic": topic,
                        "phase": day["phase"],
                        "sourceRef": source_ref or "Roadmap",
                        "firstSeenDay": day_num,
                        "isPreseededAiAssisted": lc_num in PRESEEDED_AI_PROBLEMS,
                        "url": f"https://leetcode.com/problemset/?search={lc_num}",
                    }
            elif code == "m2" and lc_ids:
                for lc_num in lc_ids:
                    if lc_num not in problems_map:
                        problems_map[lc_num] = {
                            "leetcodeNumber": lc_num,
                            "title": f"LeetCode #{lc_num}",
                            "difficulty": "M",
                            "topic": topic,
                            "phase": day["phase"],
                            "sourceRef": "Mock Sprint",
                            "firstSeenDay": day_num,
                            "isPreseededAiAssisted": lc_num in PRESEEDED_AI_PROBLEMS,
                            "url": f"https://leetcode.com/problemset/?search={lc_num}",
                        }

    if day["apt"] or apt_items:
        archived_aptitude.append({
            "originalDayNumber": day_num,
            "originalDate": orig_date,
            "revisedDate": new_date,
            "aptTopic": day["apt"],
            "items": apt_items,
        })

    raw_active_days.append({
        "dayNumber": day_num,
        "date": new_date,
        "originalDate": orig_date,
        "phase": day["phase"],
        "title": day["title"],
        "workloadNote": None,
        "items": active_items,
    })

# Ensure all 11 pre-seeded problems exist in problems_map with clean titles
for lc_num, (title, diff, topic) in PRESEEDED_AI_PROBLEMS.items():
    if lc_num not in problems_map:
        problems_map[lc_num] = {
            "leetcodeNumber": lc_num,
            "title": title,
            "difficulty": diff,
            "topic": topic,
            "phase": 1 if lc_num not in (509, 326) else 2,
            "sourceRef": "Pre-seeded AI-Assisted",
            "firstSeenDay": 1 if lc_num in (7, 9, 1281, 2520, 412) else (2 if lc_num in (118, 119, 1572, 1295) else 14),
            "isPreseededAiAssisted": True,
            "url": f"https://leetcode.com/problemset/?search={lc_num}",
        }
    else:
        problems_map[lc_num]["isPreseededAiAssisted"] = True
        problems_map[lc_num]["title"] = title

# 2. Workload balancing while preserving exact original learning order & 100% of items:
# - Day 4 (2026-12-01): light study workload (max ~7 items; move extra Day 4 coding items to Day 6/7)
# - Day 5 (2026-12-02): light revision workload (already 3 items; keep light)
# - Day 6 (2026-12-10): manageable re-entry day after Dec 3-9 exam break (revision + gradual Arrays II return; keep <= 8 items)
# - Heavy days (Day 7, Day 9, Day 11 Binary Search, Day 36 Graphs III): balance surplus tail coding items onto adjacent lighter days (Day 8 "No new video", Day 12 weekly review, Day 37 catch-up) preserving order.

def move_items(src_day_num: int, dst_day_num: int, predicate, reason: str, insert_front: bool = False):
    src = raw_active_days[src_day_num - 1]
    dst = raw_active_days[dst_day_num - 1]
    kept = []
    moved = []
    for item in src["items"]:
        if predicate(item):
            item["currentDayNumber"] = dst_day_num
            item["currentDate"] = dst["date"]
            item["isRescheduled"] = True
            item["rescheduleReason"] = reason
            moved.append(item)
        else:
            kept.append(item)
    src["items"] = kept
    if insert_front:
        # Insert after video lessons on dst if any, preserving order
        video_prefix = [x for x in dst["items"] if x["taskType"] == "video_lesson"]
        rest = [x for x in dst["items"] if x["taskType"] != "video_lesson"]
        dst["items"] = video_prefix + moved + rest
    else:
        # Insert before revision/error-log tail on dst
        head = [x for x in dst["items"] if x["taskType"] != "revision"]
        tail = [x for x in dst["items"] if x["taskType"] == "revision"]
        dst["items"] = head + moved + tail

# Lighten Dec 1 (Day 4): keep Sigma Arrays I + LC 88, 136, 121, 50 + NQT LC 88 + Error log (7 items); move LC 169, 414, 1752, 485 + Day 4 Revise to Day 6/7
move_items(
    4, 6,
    lambda it: it["leetcodeNumbers"] and it["leetcodeNumbers"][0] in (169, 414, 1752, 485) and it["taskType"] == "coding_practice",
    "Lightened 1 Dec workload; shifted to post-exam re-entry window",
    insert_front=True,
)
# Lighten Dec 10 (Day 6) re-entry day: move Arrays II heavy tail (LC 18, 15, 11, 74, 26, 189, 283) to Day 8 (which has "No new video")
move_items(
    6, 8,
    lambda it: it["originalDayNumber"] == 6 and it["taskType"] == "coding_practice" and any(n in it["leetcodeNumbers"] for n in (18, 15, 11, 74, 26, 189, 283)),
    "Balanced 10 Dec re-entry day; moved tail Arrays II practice to Day 8 (no new video day)",
    insert_front=True,
)
# Also shift the 3 non-core Arrays I extras (LC 414, 1752, 485) from Day 6 to Day 8 so Day 6 stays a crisp 8-item re-entry day!
move_items(
    6, 8,
    lambda it: it["originalDayNumber"] == 4 and any(n in it["leetcodeNumbers"] for n in (414, 1752, 485)),
    "Balanced 10 Dec re-entry day; shifted extra Arrays I problems to Day 8",
    insert_front=True,
)
# Lighten Day 11 (Binary Search, 15 items): move last 3 Binary Search problems (LC 410, 1011, 4) to Day 12 (Weekly test & revision week 2, only 3 items)
move_items(
    11, 12,
    lambda it: it["originalDayNumber"] == 11 and it["taskType"] == "coding_practice" and any(n in it["leetcodeNumbers"] for n in (410, 1011, 4)),
    "Split heavy 15-task Binary Search day into Week 2 consolidation day",
    insert_front=True,
)
# Lighten Day 36 (Graphs III, 14 items): move last 3 Graph problems (LC 947, 1976, 695, 1091 -> move LC 695, 1091) to Day 37 (Catch-up day)
move_items(
    36, 37,
    lambda it: it["originalDayNumber"] == 36 and it["taskType"] == "coding_practice" and any(n in it["leetcodeNumbers"] for n in (695, 1091)),
    "Split heavy Graphs III day onto Day 37 catch-up day",
    insert_front=True,
)

# Add explicit workload notes for milestone days
raw_active_days[3]["workloadNote"] = "Light study day (1 Dec) ahead of examination period — heavy Arrays I extras moved forward without dropping tasks."
raw_active_days[4]["workloadNote"] = "Light revision day (2 Dec) — consolidate Week 1 coding before the 3–9 Dec examination break."
raw_active_days[5]["workloadNote"] = "Post-exam re-entry day (10 Dec) — revise previously attempted Day 1–4 problems and ease gradually into Arrays II."

# Validate zero dropped & zero duplicated active items
total_original_active = sum(
    1 for day in data["days"] for item in day["items"] if not is_aptitude_item(item[0], item[1])
)
flattened_after = [it for d in raw_active_days for it in d["items"]]
assert len(flattened_after) == total_original_active, f"Mismatch: {len(flattened_after)} vs {total_original_active}"
assert len({it["id"] for it in flattened_after}) == total_original_active, "Duplicate task IDs detected!"

phases = [
    {
        "phaseNumber": idx + 1,
        "title": f"Phase {idx + 1}: {ph[0]}",
        "objective": ph[0],
        "doneCriteria": ph[1],
    }
    for idx, ph in enumerate(data["ph"])
]

output_roadmap = {
    "meta": {
        "sourceFile": "TCS NQT Prime plan_ 17 Nov to 31 Jan (1).html",
        "totalProductiveDays": 75,
        "startDate": "2026-11-28",
        "endDate": "2027-02-17",
        "examBreakStart": "2026-12-03",
        "examBreakEnd": "2026-12-09",
        "examBreakDates": BREAK_DATES,
        "examBreakLabel": "COLLEGE EXAMINATION BREAK — NO STUDY ACTIVITIES",
        "totalActiveTasks": len(flattened_after),
        "totalArchivedAptitudeTasks": sum(len(x["items"]) for x in archived_aptitude),
        "rescheduledTaskCount": sum(1 for it in flattened_after if it["isRescheduled"]),
    },
    "phases": phases,
    "days": raw_active_days,
    "problems": sorted(problems_map.values(), key=lambda x: x["leetcodeNumber"]),
    "resourcesHtml": data["res"],
    "legacyTimetable": data["tt"],
    "legacySundayTimetable": data["sun"],
    "legacySeedKeys": data["seed"],
}

(OUT_DIR / "roadmap-seed.json").write_text(json.dumps(output_roadmap, indent=2, ensure_ascii=False), encoding="utf-8")
(OUT_DIR / "archived-aptitude.json").write_text(json.dumps(archived_aptitude, indent=2, ensure_ascii=False), encoding="utf-8")

print("Extracted successfully:")
print("  Active tasks:", output_roadmap["meta"]["totalActiveTasks"])
print("  Archived aptitude tasks:", output_roadmap["meta"]["totalArchivedAptitudeTasks"])
print("  Rescheduled balanced tasks:", output_roadmap["meta"]["rescheduledTaskCount"])
print("  Unique LeetCode problems:", len(output_roadmap["problems"]))
print("  Day 4 tasks:", len(raw_active_days[3]["items"]), "| Day 5 tasks:", len(raw_active_days[4]["items"]), "| Day 6 tasks:", len(raw_active_days[5]["items"]))
