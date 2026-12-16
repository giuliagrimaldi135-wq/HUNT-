"""Tests for contacts.py: only emails written on the brand's own site and domain."""
import unittest

import contacts


class Emails(unittest.TestCase):
    def test_keeps_only_brand_domain_and_useful_roles(self):
        page = ('<a href="mailto:careers@brand.it">x</a> info@brand.it privacy@brand.it '
                'orders@brand.it mario.rossi@brand.it jobs@other.com logo@2x.png hr@shop.brand.it')
        got = contacts.emails_in(page, "https://www.brand.it")
        self.assertEqual(got, [("careers@brand.it", "hr"), ("info@brand.it", "general"), ("hr@shop.brand.it", "hr")])

    def test_encoded_mailto_is_read(self):
        self.assertEqual(contacts.emails_in("mailto:lavora%40brand.com", "https://brand.com"), [("lavora@brand.com", "hr")])

    def test_hr_email_wins_and_source_page_is_kept(self):
        pages = {"https://brand.com/": "info@brand.com", "https://brand.com/careers": "write to jobs@brand.com"}
        got = contacts.best_contact("https://brand.com", None, read=lambda url, robots: pages.get(url, ""))
        self.assertEqual(got, {"email": "jobs@brand.com", "kind": "hr", "source_url": "https://brand.com/careers"})

    def test_general_email_when_no_hr_and_none_when_nothing(self):
        got = contacts.best_contact("https://brand.com", None, read=lambda url, robots: "hello@brand.com" if url.endswith("/contact") else "")
        self.assertEqual(got, {"email": "hello@brand.com", "kind": "general", "source_url": "https://brand.com/contact"})
        self.assertIsNone(contacts.best_contact("https://brand.com", None, read=lambda url, robots: ""))

    def test_co_uk_domain(self):
        self.assertEqual(contacts.emails_in("careers@brand.co.uk", "https://www.brand.co.uk"), [("careers@brand.co.uk", "hr")])


if __name__ == "__main__":
    unittest.main()
