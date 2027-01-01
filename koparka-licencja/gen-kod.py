# Generator kodow licencji PuszKoparka (offline, bez serwera).
#   python gen-kod.py 30 5     -> 5 kodow waznych 30 dni od dzisiaj
# Przy pierwszym uruchomieniu tworzy sekret.txt (TEN SAM sekret musi byc wpisany w GitHub jako PK_SECRET).
import base64, hashlib, hmac, os, secrets, sys, csv
from datetime import date, timedelta
HERE = os.path.dirname(os.path.abspath(__file__))
SF = os.path.join(HERE, "sekret.txt")
if not os.path.exists(SF):
    open(SF, "w").write(secrets.token_hex(24))
    print("Utworzono sekret.txt. Wpisz jego zawartosc w GitHub -> repo -> Settings -> Secrets and variables -> Actions -> New secret,")
    print("nazwa: PK_SECRET. Potem zbuduj moda jeszcze raz. NIE pokazuj sekretu nikomu i nie wrzucaj go do repozytorium!\n")
SECRET = open(SF).read().strip().encode()
days = int(sys.argv[1]) if len(sys.argv) > 1 else 30
count = int(sys.argv[2]) if len(sys.argv) > 2 else 1
exp = date.today() + timedelta(days=days)
day = (exp - date(2026, 1, 1)).days
out = []
for _ in range(count):
    head = day.to_bytes(2, "big") + secrets.token_bytes(2)
    mac = hmac.new(SECRET, head, hashlib.sha256).digest()[:6]
    c = base64.b32encode(head + mac).decode().rstrip("=")
    out.append("-".join(c[i:i + 4] for i in range(0, 16, 4)))
with open(os.path.join(HERE, "wydane.csv"), "a", newline="") as f:
    w = csv.writer(f)
    for c in out: w.writerow([c, date.today().isoformat(), exp.isoformat()])
print(f"Kody wazne do {exp.isoformat()} (wlacznie):")
for c in out: print("  " + c)
