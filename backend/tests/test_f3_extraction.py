"""F3 Tender extraction unit tests."""

from __future__ import annotations

import unittest

from chatbot.services.extraction_service import ExtractionService


class ExtractionServiceUnitTests(unittest.TestCase):
    def setUp(self) -> None:
        self.service = ExtractionService()

    def test_extract_requirements_section_text_excludes_other_sections(self) -> None:
        text = """
1 BACKGROUND
The system should support reporting, but this is narrative context.

2 ELIGIBILITY CRITERIA
Bidder must be registered and have five years of experience.

3 TECHNICAL REQUIREMENTS
ERP-01 Multi-tenant ERP with role-based access control ERP Core Yes
CS-01 ISO 27001 controls and SIEM monitoring Cybersecurity Yes

4 EVALUATION CRITERIA
Past experience carries weight.
"""

        requirements_text = self.service._extract_requirements_section_text(text)

        self.assertIn("TECHNICAL REQUIREMENTS", requirements_text)
        self.assertIn("ERP-01", requirements_text)
        self.assertNotIn("ELIGIBILITY CRITERIA", requirements_text)
        self.assertNotIn("BACKGROUND", requirements_text)
        self.assertNotIn("EVALUATION CRITERIA", requirements_text)

    def test_parse_requirements_table_only_receives_requirements_section(self) -> None:
        text = """
2 ELIGIBILITY CRITERIA
CS-99 Bidder must hold ISO certification Cybersecurity Yes

3 TECHNICAL REQUIREMENTS
CS-01 ISO 27001 controls and SIEM monitoring Cybersecurity Yes
"""

        requirements_text = self.service._extract_requirements_section_text(text)
        rows = self.service._parse_requirements_table(requirements_text)

        self.assertEqual([row["id"] for row in rows], ["CS-01"])


if __name__ == "__main__":
    unittest.main()
