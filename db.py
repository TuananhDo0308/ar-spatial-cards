import sqlite3
import json
import os
import re
import zipfile
import xml.etree.ElementTree as ET

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DB_PATH = os.path.join(BASE_DIR, "database.sqlite")
DEFAULT_XLSX_PATH = os.path.join(BASE_DIR, "[QT][ANLS 2026][IDEA AR].xlsx")
OFFLINE_JS_PATH = os.path.join(BASE_DIR, "data", "locations.js")

REGION_COLORS = {
    "Miền Bắc": "#941B1E",    # Đỏ Son Di Sản (Backdrop ANLS.pdf)
    "Miền Trung": "#C7832B",  # Vàng Đất Di Sản (Backdrop ANLS.pdf)
    "Miền Nam": "#286936",    # Xanh Lá Di Sản (Backdrop ANLS.pdf)
}

# Ánh xạ tỉnh/thành phố mặc định cho từng địa điểm trong sheet (mỗi tỉnh tối đa 1 địa điểm theo rule)
PROVINCE_HINTS = {
    "hoàng thành thăng long": "Hà Nội",
    "vịnh hạ long": "Quảng Ninh",
    "quần thể danh thắng tràng an": "Ninh Bình",
    "bản cát cát": "Lào Cai",
    "thác bản giốc": "Cao Bằng",
    "lô lô chải": "Hà Giang",
    "cao nguyên đá đồng văn": "Hà Giang",
    "kinh thành huế": "Thừa Thiên Huế",
    "phố cổ hội an": "Quảng Nam",
    "vườn quốc gia phong nha - kẻ bàng": "Quảng Bình",
    "tháp bánh ít": "Bình Định",
    "tháp nhạn": "Phú Yên",
    "đền cuông": "Nghệ An",
    "núi bà đen": "Tây Ninh",
    "langbiang": "Lâm Đồng",
    "hồ tràm": "Bà Rịa - Vũng Tàu",
    "chợ nổi cái răng": "Cần Thơ",
    "côn đảo": "Bà Rịa - Vũng Tàu",
    "đảo nam du": "Kiên Giang",
}

# Ánh xạ asset cục bộ nếu đã có sẵn trong thư mục assets/
LOCAL_ASSET_MAP = {
    "phố cổ hội an": {"image_url": "assets/card-hoian.jpg", "video_url": "assets/videos/HoiAn.mp4"},
    "vịnh hạ long": {"image_url": "assets/card-halong.jpg", "video_url": "assets/videos/VinhHaLong.mp4"},
}


def extract_drive_file_id(url):
    if not url:
        return None
    m = re.search(r"/file/d/([a-zA-Z0-9_-]+)", str(url))
    if m:
        return m.group(1)
    m = re.search(r"[?&]id=([a-zA-Z0-9_-]+)", str(url))
    if m:
        return m.group(1)
    return None


def drive_to_thumbnail(url, width=1280):
    fid = extract_drive_file_id(url)
    if fid:
        return f"https://drive.google.com/thumbnail?id={fid}&sz=w{width}"
    return ""


def normalize_region_and_owner(raw_region):
    text = str(raw_region or "").strip()
    if not text:
        return "", ""
    owner = ""
    m = re.search(r"\(([^)]+)\)", text)
    if m:
        owner = m.group(1).strip()
        region = re.sub(r"\s*\([^)]*\)\s*", "", text).strip()
    else:
        region = text
    return region, owner


def infer_province(name):
    clean = str(name or "").strip()
    lower = clean.lower()
    # Nếu tên có ngoặc "(Quảng Nam)" hoặc gạch ngang "- Tây Ninh"
    m_paren = re.search(r"\(([^)]+)\)", clean)
    if m_paren and "cũ" not in m_paren.group(1).lower():
        return m_paren.group(1).strip()
    if " - " in clean:
        parts = clean.split(" - ")
        cand = re.sub(r"\s*\(cũ\)\s*", "", parts[-1], flags=re.IGNORECASE).strip()
        if cand:
            return cand
    for key, prov in PROVINCE_HINTS.items():
        if key in lower:
            return prov
    return "Việt Nam"


def parse_excel_sheet(xlsx_path=DEFAULT_XLSX_PATH):
    """Đọc trực tiếp file [QT][ANLS 2026][IDEA AR].xlsx (không cần openpyxl), trích xuất cả text lẫn hyperlink."""
    if not os.path.exists(xlsx_path):
        return []

    ns = {
        "a": "http://schemas.openxmlformats.org/spreadsheetml/2006/main",
        "r": "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
    }

    rows_data = []
    with zipfile.ZipFile(xlsx_path, "r") as z:
        shared_strings = []
        if "xl/sharedStrings.xml" in z.namelist():
            root = ET.fromstring(z.read("xl/sharedStrings.xml"))
            for si in root.findall("a:si", ns):
                shared_strings.append("".join(t.text or "" for t in si.findall(".//a:t", ns)))

        rels = {}
        if "xl/worksheets/_rels/sheet1.xml.rels" in z.namelist():
            rroot = ET.fromstring(z.read("xl/worksheets/_rels/sheet1.xml.rels"))
            for rel in rroot:
                rels[rel.attrib.get("Id")] = rel.attrib.get("Target")

        sroot = ET.fromstring(z.read("xl/worksheets/sheet1.xml"))
        hl_map = {}
        for hl in sroot.findall(".//a:hyperlink", ns):
            ref = hl.attrib.get("ref")
            rid = hl.attrib.get("{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id")
            if rid in rels:
                hl_map[ref] = rels[rid]

        current_region = "Miền Bắc"
        current_owner = ""
        seq_idx = 0

        for row in sroot.findall(".//a:row", ns):
            rnum = int(row.attrib.get("r", "0"))
            if rnum < 4:
                continue  # Bỏ qua tiêu đề & ghi chú dòng 1-3

            cells = {}
            urls = {}
            for c in row.findall("a:c", ns):
                ref = c.attrib.get("r", "")
                col = "".join(ch for ch in ref if ch.isalpha())
                t = c.attrib.get("t")
                v = c.find("a:v", ns)
                val = ""
                if v is not None and v.text is not None:
                    val = shared_strings[int(v.text)] if t == "s" else v.text
                cells[col] = str(val).strip()
                if ref in hl_map:
                    urls[col] = hl_map[ref].strip()

            name = cells.get("C", "").strip()
            if not name:
                continue

            if cells.get("B"):
                reg, own = normalize_region_and_owner(cells.get("B"))
                if reg:
                    current_region = reg
                if own:
                    current_owner = own

            province = infer_province(name)
            badge_color = REGION_COLORS.get(current_region, "#10b981")

            img_drive_url = urls.get("G", "")
            vid_drive_url = urls.get("H", "")
            note_val = urls.get("I", "") or cells.get("I", "")

            lower_name = name.lower()
            local_img = ""
            local_vid = ""
            for k, v in LOCAL_ASSET_MAP.items():
                if k in lower_name:
                    local_img = v.get("image_url", "")
                    local_vid = v.get("video_url", "")
                    break

            # Ưu tiên ảnh & video cục bộ đã tải từ Drive (assets/locations/loc-XX.jpg & assets/videos/loc-XX.mp4)
            loc_img_rel = f"assets/locations/loc-{seq_idx:02d}.jpg"
            loc_vid_rel = f"assets/videos/loc-{seq_idx:02d}.mp4"
            if os.path.exists(os.path.join(BASE_DIR, loc_img_rel)):
                image_url = loc_img_rel
            else:
                image_url = local_img or drive_to_thumbnail(img_drive_url)

            if os.path.exists(os.path.join(BASE_DIR, loc_vid_rel)):
                video_url = loc_vid_rel
            else:
                video_url = local_vid

            rows_data.append({
                "id": seq_idx,
                "stt": seq_idx + 1,
                "target_index": seq_idx,
                "target_name": f"target-{seq_idx}",
                "region": current_region,
                "owner": current_owner,
                "name": name,
                "province": province,
                "badge_color": badge_color,
                "description": cells.get("D", "").strip(),
                "history": cells.get("E", "").strip(),
                "random_fact": cells.get("F", "").strip(),
                "image_label": cells.get("G", "").strip(),
                "image_drive_url": img_drive_url,
                "image_url": image_url,
                "video_label": cells.get("H", "").strip(),
                "video_drive_url": vid_drive_url,
                "video_url": video_url,
                "aspect_ratio": "16:9",
                "note": note_val.strip(),
                "map_query": f"{name}, {province}",
            })
            seq_idx += 1

    return rows_data


def get_connection():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def _create_schema(cursor):
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS locations (
        id INTEGER PRIMARY KEY,
        stt INTEGER DEFAULT 1,
        target_index INTEGER DEFAULT 0,
        target_name TEXT DEFAULT 'target-0',
        region TEXT NOT NULL DEFAULT 'Miền Bắc',
        owner TEXT DEFAULT '',
        name TEXT NOT NULL,
        province TEXT DEFAULT '',
        badge_color TEXT DEFAULT '#10b981',
        description TEXT DEFAULT '',
        history TEXT DEFAULT '',
        random_fact TEXT DEFAULT '',
        image_label TEXT DEFAULT '',
        image_drive_url TEXT DEFAULT '',
        image_url TEXT DEFAULT '',
        video_label TEXT DEFAULT '',
        video_drive_url TEXT DEFAULT '',
        video_url TEXT DEFAULT '',
        aspect_ratio TEXT DEFAULT '16:9',
        note TEXT DEFAULT '',
        map_query TEXT DEFAULT '',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
    """)


def _has_new_schema(cursor):
    cursor.execute("PRAGMA table_info(locations)")
    cols = {row[1] for row in cursor.fetchall()}
    required = {"region", "description", "history", "random_fact", "image_drive_url", "video_drive_url", "note"}
    return required.issubset(cols)


def _insert_items(cursor, items):
    cursor.executemany("""
    INSERT INTO locations (
        id, stt, target_index, target_name, region, owner, name, province, badge_color,
        description, history, random_fact, image_label, image_drive_url, image_url,
        video_label, video_drive_url, video_url, aspect_ratio, note, map_query
    ) VALUES (
        :id, :stt, :target_index, :target_name, :region, :owner, :name, :province, :badge_color,
        :description, :history, :random_fact, :image_label, :image_drive_url, :image_url,
        :video_label, :video_drive_url, :video_url, :aspect_ratio, :note, :map_query
    )
    """, items)


def sync_from_excel(xlsx_path=DEFAULT_XLSX_PATH):
    """Đọc lại toàn bộ sheet Excel và đồng bộ vào SQLite + file data/locations.js."""
    items = parse_excel_sheet(xlsx_path)
    if not items:
        return 0
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("DROP TABLE IF EXISTS locations")
    _create_schema(cursor)
    _insert_items(cursor, items)
    conn.commit()
    conn.close()
    export_offline_js()
    return len(items)


def init_db(force_reseed=False):
    conn = get_connection()
    cursor = conn.cursor()

    cursor.execute("SELECT name FROM sqlite_master WHERE type='table' AND name='locations'")
    table_exists = cursor.fetchone() is not None

    if force_reseed or (table_exists and not _has_new_schema(cursor)):
        cursor.execute("DROP TABLE IF EXISTS locations")
        table_exists = False

    _create_schema(cursor)

    cursor.execute("SELECT COUNT(*) FROM locations")
    count = cursor.fetchone()[0]

    if count == 0:
        items = parse_excel_sheet(DEFAULT_XLSX_PATH)
        if items:
            _insert_items(cursor, items)
            conn.commit()
    conn.close()


def _format_row(row):
    item = dict(row)
    # Bổ sung alias camelCase cho frontend dùng thuận tiện
    item["badgeColor"] = item.get("badge_color") or REGION_COLORS.get(item.get("region"), "#10b981")
    item["city"] = item.get("province") or "Việt Nam"
    item["imageUrl"] = item.get("image_url") or drive_to_thumbnail(item.get("image_drive_url"))
    item["videoUrl"] = item.get("video_url") or ""
    item["mapQuery"] = item.get("map_query") or f"{item.get('name', '')}, {item.get('province', '')}"
    return item


def get_all_locations():
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM locations ORDER BY stt ASC, id ASC")
    rows = cursor.fetchall()
    conn.close()
    result = {}
    for r in rows:
        item = _format_row(r)
        result[str(item["id"])] = item
    return result


def get_location_by_index(card_id):
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM locations WHERE id = ?", (card_id,))
    row = cursor.fetchone()
    conn.close()
    return _format_row(row) if row else None


def upsert_location(data):
    conn = get_connection()
    cursor = conn.cursor()

    raw_id = data.get("id")
    if raw_id is None or str(raw_id).strip() == "":
        cursor.execute("SELECT COALESCE(MAX(id), -1) + 1 FROM locations")
        card_id = int(cursor.fetchone()[0])
    else:
        card_id = int(raw_id)

    region = (data.get("region") or "Miền Bắc").strip()
    badge_color = (data.get("badge_color") or data.get("badgeColor") or REGION_COLORS.get(region, "#10b981")).strip()
    name = (data.get("name") or "Chưa đặt tên").strip()
    province = (data.get("province") or data.get("city") or infer_province(name)).strip()
    target_index = int(data.get("target_index", card_id))
    stt = int(data.get("stt", card_id + 1))
    image_drive_url = (data.get("image_drive_url") or "").strip()
    image_url = (data.get("image_url") or data.get("imageUrl") or drive_to_thumbnail(image_drive_url)).strip()
    video_drive_url = (data.get("video_drive_url") or "").strip()
    video_url = (data.get("video_url") or data.get("videoUrl") or "").strip()

    payload = {
        "id": card_id,
        "stt": stt,
        "target_index": target_index,
        "target_name": (data.get("target_name") or f"target-{target_index}").strip(),
        "region": region,
        "owner": (data.get("owner") or "").strip(),
        "name": name,
        "province": province,
        "badge_color": badge_color,
        "description": (data.get("description") or "").strip(),
        "history": (data.get("history") or "").strip(),
        "random_fact": (data.get("random_fact") or "").strip(),
        "image_label": (data.get("image_label") or "").strip(),
        "image_drive_url": image_drive_url,
        "image_url": image_url,
        "video_label": (data.get("video_label") or "").strip(),
        "video_drive_url": video_drive_url,
        "video_url": video_url,
        "aspect_ratio": (data.get("aspect_ratio") or "16:9").strip(),
        "note": (data.get("note") or "").strip(),
        "map_query": (data.get("map_query") or data.get("mapQuery") or f"{name}, {province}").strip(),
    }

    cursor.execute("""
    INSERT INTO locations (
        id, stt, target_index, target_name, region, owner, name, province, badge_color,
        description, history, random_fact, image_label, image_drive_url, image_url,
        video_label, video_drive_url, video_url, aspect_ratio, note, map_query, updated_at
    ) VALUES (
        :id, :stt, :target_index, :target_name, :region, :owner, :name, :province, :badge_color,
        :description, :history, :random_fact, :image_label, :image_drive_url, :image_url,
        :video_label, :video_drive_url, :video_url, :aspect_ratio, :note, :map_query, CURRENT_TIMESTAMP
    )
    ON CONFLICT(id) DO UPDATE SET
        stt=excluded.stt,
        target_index=excluded.target_index,
        target_name=excluded.target_name,
        region=excluded.region,
        owner=excluded.owner,
        name=excluded.name,
        province=excluded.province,
        badge_color=excluded.badge_color,
        description=excluded.description,
        history=excluded.history,
        random_fact=excluded.random_fact,
        image_label=excluded.image_label,
        image_drive_url=excluded.image_drive_url,
        image_url=excluded.image_url,
        video_label=excluded.video_label,
        video_drive_url=excluded.video_drive_url,
        video_url=excluded.video_url,
        aspect_ratio=excluded.aspect_ratio,
        note=excluded.note,
        map_query=excluded.map_query,
        updated_at=CURRENT_TIMESTAMP
    """, payload)
    conn.commit()
    conn.close()
    export_offline_js()
    return get_location_by_index(card_id)


def delete_location(card_id):
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("DELETE FROM locations WHERE id = ?", (int(card_id),))
    deleted = cursor.rowcount
    conn.commit()
    conn.close()
    if deleted:
        export_offline_js()
    return deleted > 0


def export_offline_js(output_path=OFFLINE_JS_PATH):
    """Đồng bộ toàn bộ dữ liệu từ SQLite ra data/locations.js để dùng offline & Vercel API."""
    data = get_all_locations()
    os.makedirs(os.path.dirname(output_path), exist_ok=True)
    content = (
        "// Auto-generated from database.sqlite ([QT][ANLS 2026][IDEA AR].xlsx)\n"
        "const LOCATIONS_DATA = "
        + json.dumps(data, ensure_ascii=False, indent=2)
        + ";\n\n"
        "if (typeof module !== 'undefined' && module.exports) {\n"
        "  module.exports = LOCATIONS_DATA;\n"
        "}\n"
    )
    with open(output_path, "w", encoding="utf-8") as f:
        f.write(content)
    return len(data)


if __name__ == "__main__":
    count = sync_from_excel()
    print(f"Database synced from Excel successfully! Total locations: {count}")
