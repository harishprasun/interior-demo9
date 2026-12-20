# Creates tenants-template.xlsx and demo customer JSON files.
import sys, os, json, hashlib, base64, datetime
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment
from openpyxl.worksheet.datavalidation import DataValidation
OUT = sys.argv[1]
COLS = [("key","Website ID used in the link ?c=… (3–48 lowercase letters, numbers, dashes). Make it hard to guess, e.g. sri-homes-7k2p"),
 ("business_name","Business name"),("tagline","Short tagline"),("principal_designer","Principal designer / photographer name"),
 ("phone","Phone number shown on the site"),("whatsapp","WhatsApp number with country code, digits only, e.g. 919876543210"),("email","Email"),
 ("address","Street address"),("city","City"),("state","State"),("pincode","PIN code"),("hours","Opening hours text"),
 ("areas","Areas served, comma separated"),("maps_url","Google Maps share link (https://…)"),("map_query","Text the embedded map searches for, e.g. business name + area"),
 ("facebook","https:// link or blank"),("instagram","https:// link or blank"),("youtube","https:// link or blank"),("pinterest","https:// link or blank"),("linkedin","https:// link or blank"),
 ("theme_preset","peacock, terracotta, teak, indigo, sage or charcoal"),("brand_color","Optional #hex override"),("accent_color","Optional #hex override"),
 ("font_pair","fraunces-outfit, playfair-inter, cormorant-jost, marcellus-manrope, dmserif-dmsans, italiana-mulish, syne-figtree, poppins-poppins"),
 ("visible_pages","all, or presets starter / home / office / commercial, plus page IDs (see Page IDs sheet), comma separated. Legal pages, contact and home are always on."),
 ("status","active or suspended"),("demo_expires","Date the demo stops working (YYYY-MM-DD), blank = never"),
 ("allowed_hosts","Extra domains allowed to show this site, e.g. www.customer.in"),
 ("image_limit","Blank = 200"),("video_limit","Blank = 30"),("storage_gb","Blank = 1"),
 ("admin_password","Customer's editor password (10+ chars, letters and numbers). Leave blank to keep the existing password."),("notes","Private notes")]
ROWS = [
 ["sri-homes-7k2p","Sri Homes Interiors","Interiors for modern Chennai families","R. Priya","+91 90000 11111","919000011111","hello@srihomes.example","12 Example Road, Velachery","Chennai","Tamil Nadu","600042","Mon–Sat, 9:30 am – 7:30 pm","Velachery, Medavakkam, Pallikaranai, OMR","https://www.google.com/maps/search/?api=1&query=Velachery+Chennai","Velachery, Chennai","","https://www.instagram.com/","","","","terracotta","","","cormorant-jost","starter","active","2027-06-30","","","","","Demo-Pass-2027","Demo customer 1"],
 ["kovai-spaces-q8m3","Kovai Spaces","Workplaces and homes, thoughtfully built","S. Arun","+91 90000 22222","919000022222","studio@kovaispaces.example","45 Sample Street, RS Puram","Coimbatore","Tamil Nadu","641002","Mon–Sat, 10 am – 7 pm","RS Puram, Saibaba Colony, Peelamedu, Race Course","https://www.google.com/maps/search/?api=1&query=RS+Puram+Coimbatore","RS Puram, Coimbatore","https://www.facebook.com/","https://www.instagram.com/","https://www.youtube.com/","","","indigo","","","marcellus-manrope","all","active","","","","","","Demo-Pass-2027","Demo customer 2"],
]
def make_template(path, pages):
    wb = Workbook(); ws = wb.active; ws.title = "Tenants"
    for i,(c,_) in enumerate(COLS,1):
        cell = ws.cell(1,i,c); cell.font = Font(bold=True,color="FFFFFF"); cell.fill = PatternFill("solid", fgColor="0E4B4A")
        ws.column_dimensions[cell.column_letter].width = max(14, min(34, len(c)+6))
    for r in ROWS: ws.append(r)
    ws.freeze_panes = "B2"
    dv = DataValidation(type="list", formula1='"active,suspended"', allow_blank=True); ws.add_data_validation(dv); dv.add("Z2:Z500")
    dv2 = DataValidation(type="list", formula1='"peacock,terracotta,teak,indigo,sage,charcoal"', allow_blank=True); ws.add_data_validation(dv2); dv2.add("U2:U500")
    h = wb.create_sheet("How to use")
    h.column_dimensions["A"].width = 22; h.column_dimensions["B"].width = 110
    h.append(["Column","What to enter"]); h["A1"].font = h["B1"].font = Font(bold=True)
    for c,dsc in COLS: h.append([c,dsc])
    h.append([]); h.append(["Steps","1) Fill one row per customer.  2) Open /admin/owner/ on your website, sign in, choose this file.  3) Fix any red errors, then press Publish.  4) Send each customer their link (…/index.html?c=KEY) and password."])
    h.append(["Note","Keep this file private. Passwords are never uploaded: the owner page turns them into a secure lock before publishing."])
    p = wb.create_sheet("Page IDs"); p.append(["page_id","Page","Group"]); p["A1"].font = p["B1"].font = p["C1"].font = Font(bold=True)
    p.column_dimensions["A"].width = 46; p.column_dimensions["B"].width = 40
    for pg in pages:
        if pg["id"] != "404": p.append([pg["id"], pg["label"], pg["group"]])
    wb.save(path)

def auth(pw):
    salt = os.urandom(16); bits = hashlib.pbkdf2_hmac("sha256", pw.encode(), salt, 310000, 64)
    return {"v":1,"salt":base64.b64encode(salt).decode(),"iter":310000,"verifier":base64.b64encode(hashlib.sha256(bits[:32]).digest()).decode()}

if __name__ == "__main__":
    pages = json.load(open(f"{OUT}/data/pages.json"))
    make_template(f"{OUT}/admin/owner/tenants-template.xlsx", pages)
    PRE = {"peacock":None}
    presets = {"terracotta":{"bg":"#f7f1ea","surface":"#fffbf6","ink":"#24170f","muted":"#6e5d52","brand":"#9c4a2f","accent":"#c99a4b","line":"#eadccd"},
               "indigo":{"bg":"#f2f1f6","surface":"#fbfbfe","ink":"#15162a","muted":"#5d5f74","brand":"#27306b","accent":"#c19a55","line":"#dcdcea"}}
    fonts = {"cormorant-jost":("Cormorant Garamond","Jost"),"marcellus-manrope":("Marcellus","Manrope")}
    starter = ["home","contact","sitemap","privacy-policy","terms-and-conditions","cookie-policy","disclaimer","refund-and-return-policy","about","projects","gallery","hub-home","home-modular-kitchen-design","home-wardrobes-and-loft","home-pooja-unit","home-living-room-interior","home-bed-room-interior"]
    keys = []
    for r in ROWS:
        d = dict(zip([c for c,_ in COLS], r))
        biz = {k:v for k,v in {"name":d["business_name"],"tagline":d["tagline"],"principal":d["principal_designer"],"phone":d["phone"],"whatsapp":d["whatsapp"],"email":d["email"],"address":d["address"],"city":d["city"],"state":d["state"],"pincode":d["pincode"],"hours":d["hours"],"areas":[a.strip() for a in d["areas"].split(",")],"mapsUrl":d["maps_url"],"mapQuery":d["map_query"]}.items() if v}
        t = {"key":d["key"],"status":"active","expires":d["demo_expires"],"repo":None,
             "profile":{"business":biz,"social":{k:d[k] for k in ["facebook","instagram","youtube","pinterest","linkedin"]},
                        "theme":{"preset":d["theme_preset"],"colors":presets[d["theme_preset"]],"fonts":{"display":fonts[d["font_pair"]][0],"body":fonts[d["font_pair"]][1]}}},
             "owner":{"visiblePages": starter if d["visible_pages"]=="starter" else None,"allowedHosts":[],"quota":{},"notes":d["notes"]},
             "auth":auth(d["admin_password"]),
             "content":{}}
        json.dump(t, open(f"{OUT}/data/tenants/{d['key']}.json","w"), indent=1, ensure_ascii=False)
        keys.append(d["key"])
    json.dump({"keys":sorted(keys)}, open(f"{OUT}/data/tenants/index.json","w"))
    print("ok", keys)
