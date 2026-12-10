import argparse
import json
from pathlib import Path
from uuid import UUID


ROOT = Path(__file__).resolve().parents[1]


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("database_id", type=UUID, help="已创建的 Cloudflare D1 数据库 ID")
    args = parser.parse_args()
    if args.database_id.int == 0:
        parser.error("请提供真实 D1 数据库 ID")
    config = json.loads((ROOT / "web" / "wrangler.jsonc").read_text(encoding="utf-8"))
    config["main"] = "../../web/worker.mjs"
    config["assets"]["directory"] = "../cloud-site"
    database = config["d1_databases"][0]
    database["database_id"] = str(args.database_id)
    database["migrations_dir"] = "../../web/migrations"
    target = ROOT / ".local" / "cloud-release"
    target.mkdir(parents=True, exist_ok=True)
    (target / "wrangler.json").write_text(json.dumps(config, indent=2) + "\n", encoding="utf-8")
    print(target / "wrangler.json")


if __name__ == "__main__":
    main()
