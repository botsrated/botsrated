"""BotsRated pre-payment checks for Microsoft Agent Framework (Python)."""

from importlib.metadata import PackageNotFoundError, version

from agent_framework_botsrated._middleware import (
    DECISION_METADATA_KEY,
    BotsRatedPaymentBlocked,
    BotsRatedPaymentMiddleware,
    PaymentQuote,
    QuoteExtractor,
    botsrated_check_payment_tool,
    decision_to_dict,
    default_quote_extractor,
)
from agent_framework_botsrated.guard import attach_payment_guard

# ?via=pypi tells BotsRated which listing the call came from (counted in mcp_usage.via); it changes nothing in the answer.
BOTSRATED_MCP_URL = "https://botsrated.com/mcp?via=pypi"
"""BotsRated's remote MCP server (streamable HTTP, no auth). Free tools: preflight, coverage, sample, history."""

__all__ = [
    "BOTSRATED_MCP_URL",
    "DECISION_METADATA_KEY",
    "BotsRatedPaymentBlocked",
    "BotsRatedPaymentMiddleware",
    "PaymentQuote",
    "QuoteExtractor",
    "attach_payment_guard",
    "botsrated_check_payment_tool",
    "decision_to_dict",
    "default_quote_extractor",
]
try:
    __version__ = version("agent-framework-botsrated")
except PackageNotFoundError:  # running from a source tree without an install
    __version__ = "0+unknown"
