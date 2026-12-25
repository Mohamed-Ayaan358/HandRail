import sys
import unittest
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parents[1]))
import label_v2 as v


def item(kind, html, lang='en', title='', siblings=()):
    return {'kind': kind, 'html': html, 'context': {'title': title, 'lang': lang, 'heading': '', 'siblings': list(siblings)}}


class LabelV2Tests(unittest.TestCase):
    def test_rules_read_urls_and_file_names(self):
        self.assertEqual(v.rule(item('link', '<a href="/customers/mindbody"></a>')), 'Mindbody')
        self.assertEqual(v.rule(item('img', '<img src="/a/scania-logo.png">')), 'Scania logo')
        self.assertEqual(v.rule(item('img', '<img src="/a/61ac204f33ea4648b0a60886b7fb6cb7.svg">')), '')

    def test_buttons_use_the_page_language(self):
        self.assertEqual(v.rule(item('button', '<button class="icon-search"></button>', 'cs')), 'Hledat')
        self.assertEqual(v.rule(item('button', '<button class="search-form-cancel"></button>')), 'Close')

    def test_services_and_outside_links(self):
        self.assertEqual(v.rule(item('link', '<a href="https://www.facebook.com/YahooNews"></a>'), 'yahoo.com'), 'Facebook')
        self.assertEqual(v.rule(item('link', '<a href="https://notfacebook.com/team/our-people"></a>'), 'yahoo.com'), 'Our people')
        self.assertEqual(v.rule(item('link', '<a href="https://turbotax.com/"></a>'), 'mailchimp.com'), 'Turbotax')
        self.assertEqual(v.rule(item('link', '<a href="https://www.yahoo.com/"></a>'), 'yahoo.com'), 'Yahoo home')
        self.assertEqual(v.rule(item('img', '<img src="/a/fb.svg">')), 'Facebook')

    def test_model_numbers_are_kept(self):
        self.assertEqual(v.rule(item('img', '<img src="/a/huawei-watch-gt7-pro.jpg">')), 'Huawei watch gt7 pro')

    def test_neighbours_and_placeholders(self):
        plain = '<button type="button"></button>'
        self.assertEqual(v.rule(item('button', plain, siblings=['Next stories'])), 'Previous stories')
        self.assertEqual(v.rule(item('tab', plain, siblings=['Slide 1', 'Slide 3'])), 'Slide 2')
        self.assertEqual(v.rule(item('tab', plain, siblings=['Slide 1', 'Slide 2'])), '')
        self.assertEqual(v.rule(item('searchbox', '<input placeholder="Search our store">')), 'Search our store')

    def test_neighbour_names_and_toggles(self):
        x = item('button', '<button></button>', siblings=['Previous slide', 'Choose slide'])
        self.assertEqual(v.label(x, lambda messages, schema: {'label': 'Previous slide'})['reason'], 'copied from a neighbour')
        self.assertEqual(v.rule(item('button', '<button class="nav__menu-button"><svg class="icon--open"></svg><svg class="icon--close"></svg></button>')), 'Menu')
        self.assertEqual(v.rule(item('button', '<button class="popup-close"></button>')), 'Close')

    def test_icon_meanings(self):
        plain = '<button></button>'
        self.assertEqual(v.rule(item('button', plain), icons=[('search', .98)]), 'Search')
        self.assertEqual(v.rule(item('button', plain, 'de'), icons=[('right', .98)]), 'Weiter')
        self.assertEqual(v.rule(item('button', plain), icons=[('menu', .97), ('close', .98)]), 'Menu')
        self.assertEqual(v.rule(item('button', plain), icons=[('search', .6)]), '')
        self.assertEqual(v.rule(item('button', plain), icons=[('down', .99)]), '')
        self.assertEqual(v.rule(item('button', plain, siblings=['Follow us on x', 'Follow us on tiktok']), icons=[('youtube', .97)]), 'Follow us on YouTube')

    def test_link_paths(self):
        self.assertEqual(v.rule(item('link', '<a href="https://apps.apple.com/us/app/powerwash-simulator/id6477445344"></a>'), 'apple.com'), 'Powerwash simulator on the App Store')
        self.assertEqual(v.rule(item('link', '<a href="https://tv.example.com/us/show/stick/umc.cmc.52w04zy67"></a>'), 'example.com'), 'Stick')
        self.assertEqual(v.rule(item('link', '<a href="https://www.mozilla.org/en-US/"></a>'), 'mozilla.org'), 'Mozilla home')
        self.assertEqual(v.rule(item('button', '<button><svg><use href="/icons/xmark-lg.svg"></use></svg></button>')), 'Close')

    def test_form_fields(self):
        self.assertEqual(v.rule(item('checkbox', '<input type="checkbox" name="goals[sales]">')), 'Sales')
        self.assertEqual(v.rule(item('combobox', '<select><option>English</option><option>Deutsch</option></select>')), 'Language')
        self.assertEqual(v.rule(item('combobox', '<select><option>CZK Kč</option><option>EUR €</option></select>')), 'Currency')
        self.assertEqual(v.rule(item('textbox', '<input type="text" id="n-input-v-0-2-0">')), '')
        self.assertEqual(v.rule(item('tab', '<button></button>', siblings=['Next slide', 'Slide 2 of 4', 'Slide 3 of 4'])), 'Slide 1 of 4')

    def test_rendered_page(self):
        x = item('button', '<button class="x1"></button>')
        no_model = lambda messages, schema: {'label': ''}
        self.assertEqual(v.label(x, no_model, pictured=[('menu', .97)])['label'], 'Menu')
        self.assertEqual(v.label(x, no_model, recognize=lambda html: [('close', .97)], pictured=[('menu', .97)])['label'], '')
        self.assertEqual(v.label({**x, 'rendered': {'text': 'Show filters', 'images': []}}, no_model)['label'], 'Show filters')
        self.assertEqual(v.label({**x, 'rendered': {'text': '', 'images': ['https://a.com/icons/search.svg']}}, no_model)['label'], 'Search')

    def test_site_names(self):
        self.assertEqual(v.site_name('dnsmadeeasy.com', 'DNS Made Easy | Fast DNS'), 'DNS Made Easy')
        self.assertEqual(v.site_name('www.bbc.co.uk'), 'BBC')
        self.assertEqual(v.site_name('login.okta.com', 'Okta'), 'Okta login')

    def test_unsupported_model_label_is_withheld(self):
        x = item('img', '<img src="/a/8f3a91bc.svg">', title='Payment Gateway')
        r = v.label(x, lambda messages, schema: {'label': 'Payment Gateway'})
        self.assertEqual((r['label'], r['reason']), ('', 'not supported by the markup'))


if __name__ == '__main__':
    unittest.main()
