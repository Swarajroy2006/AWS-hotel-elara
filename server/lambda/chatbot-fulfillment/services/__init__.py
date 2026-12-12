"""Small, provider-independent helpers for the Elaryn fulfillment Lambda.

The current handler remains in ``index.py`` for deployment compatibility. This
package is the safe seam for extracting pure date, presentation, and DynamoDB
query helpers without changing the Lambda entry point.
"""

__all__: list[str] = []
