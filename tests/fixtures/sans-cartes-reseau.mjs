// Test uniquement : un système qui refuse de lister ses cartes réseau (bac à sable, conteneur restreint).
import os from "node:os";

os.networkInterfaces = () => {
  throw Object.assign(new Error("uv_interface_addresses returned Unknown system error 1"), {
    code: "ERR_SYSTEM_ERROR",
  });
};
