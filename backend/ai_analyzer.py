import json
import os

from openai import OpenAI

_client: OpenAI | None = None


def _get_client() -> OpenAI:
    global _client
    if _client is None:
        api_key = os.getenv("OPENAI_API_KEY")
        if not api_key:
            raise ValueError("OPENAI_API_KEY environment variable is not set")
        _client = OpenAI(api_key=api_key)
    return _client


_SYSTEM = (
    "You are a cloud cost optimization expert. "
    "Analyze the provided Azure resources and identify cost issues. "
    "Respond ONLY with valid JSON matching the schema provided — no markdown, no prose."
)

_SCHEMA = {
    "summary": "string — one paragraph overview",
    "issues": [
        {
            "resource_name": "string — the Azure resource name",
            "resource_type": "string — e.g. over-provisioned / unused / misconfigured",
            "severity": "high | medium | low",
            "description": "string — explanation of the issue",
            "fix_command": "string — Azure CLI command to resolve the issue",
            "estimated_savings_usd": "number or null — monthly savings estimate",
        }
    ],
    "total_estimated_savings_usd": "number",
}


def analyze(resources: list[dict]) -> dict:
    prompt = (
        "Here are the Azure resources in the scanned resource group:\n\n"
        f"{json.dumps(resources, indent=2)}\n\n"
        "Analyze them for:\n"
        "- Over-provisioning (resources larger than needed)\n"
        "- Unused or idle resources (no tags, generic names, zero-value SKUs)\n"
        "- Misconfigurations\n"
        "- Wrong pricing tiers\n"
        "- General cost optimization opportunities\n\n"
        "Respond using exactly this JSON schema:\n"
        f"{json.dumps(_SCHEMA, indent=2)}"
    )

    response = _get_client().chat.completions.create(
        model="gpt-4o",
        response_format={"type": "json_object"},
        messages=[
            {"role": "system", "content": _SYSTEM},
            {"role": "user", "content": prompt},
        ],
        temperature=0.2,
    )

    return json.loads(response.choices[0].message.content)
