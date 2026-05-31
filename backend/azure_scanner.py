import json
import subprocess


class AzureCliNotFoundError(Exception):
    pass


class AzureNotLoggedInError(Exception):
    pass


class ResourceGroupNotFoundError(Exception):
    pass


def _run(cmd: list[str]) -> list:
    try:
        result = subprocess.run(
            cmd,
            capture_output=True,
            text=True,
            timeout=30,
        )
    except FileNotFoundError:
        raise AzureCliNotFoundError("Azure CLI (az) is not installed or not on PATH")

    stderr = result.stderr.lower()

    if result.returncode != 0:
        if "az login" in stderr or "aadsts" in stderr or "please run" in stderr:
            raise AzureNotLoggedInError("Not logged in to Azure — run `az login`")
        if "resourcegroupnotfound" in stderr or "could not be found" in stderr:
            raise ResourceGroupNotFoundError(f"Resource group not found")
        raise RuntimeError(result.stderr.strip() or f"az exited with code {result.returncode}")

    return json.loads(result.stdout)


def get_resource_groups() -> list[dict]:
    raw = _run(["az", "group", "list", "-o", "json"])
    return [{"name": g["name"], "location": g["location"]} for g in raw]


def get_resources(resource_group: str) -> list[dict]:
    raw = _run([
        "az", "resource", "list",
        "--resource-group", resource_group,
        "-o", "json",
    ])
    resources = []
    for r in raw:
        sku = r.get("sku")
        if isinstance(sku, dict):
            sku = sku.get("name") or sku.get("tier")
        resources.append({
            "type": r.get("type"),
            "name": r.get("name"),
            "location": r.get("location"),
            "sku": sku,
            "tags": r.get("tags") or {},
        })
    return resources
