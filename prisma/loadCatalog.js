import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
const catalogPath = path.join(path.dirname(fileURLToPath(import.meta.url)), "data", "catalog.json");
export function loadCatalog() {
    const raw = fs.readFileSync(catalogPath, "utf-8");
    return JSON.parse(raw);
}
//# sourceMappingURL=loadCatalog.js.map