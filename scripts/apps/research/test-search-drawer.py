"""Check SwiftUI drawer bindings without checking out either iOS app."""
from pathlib import Path
import sys
import unittest

from swiftanywhere import search_drawer

sys.path.insert(0, str(Path(__file__).resolve().parent / 'store-ios'))
from prepare import card_search


class DrawerTests(unittest.TestCase):
    def test_submit_and_clear(self):
        for form in ('release', 'project', 'binder'):
            with self.subTest(form=form):
                drawer = search_drawer(form)
                query = 'searchModel.query' if form == 'binder' else 'searchText'
                self.assertIn('text: $' + query + ')', drawer)
                self.assertIn(query + ' = ""', drawer)
                self.assertEqual(drawer.count('Button("Search")'), 1)
                self.assertEqual(drawer.count('.onSubmit'), 1)
                self.assertEqual(drawer.count('performSearch()'), 2 if form == 'binder' else 3)
                self.assertEqual('await performSearch()' in drawer, form != 'project')
                self.assertIn('.accessibilityLabel("Clear search")', drawer)
                self.assertIn('.glassEffect(.regular, in: Capsule())', drawer)
                self.assertNotIn('.roundedBorder', drawer)
        with self.assertRaises(ValueError):
            search_drawer('unknown')

    def test_release_placement(self):
        sample = '''            VStack {
                // Search Results
                Results()
            }
            .searchable(
                text: $searchText,
                prompt: "Test"
            )
            .safeAreaBar(edge: .top, spacing: 0) {
                gameAndFilterBar
            }
            .scrollEdgeEffectStyle(.soft, for: .top)
            .onSubmit(of: .search) {
                Task { await performSearch() }
            }
            .navigationTitle("Test")
'''
        patched = card_search(sample)
        self.assertIn(search_drawer('release') + '                gameAndFilterBar\n', patched)
        self.assertLess(patched.index('gameAndFilterBar'), patched.index('Results()'))
        self.assertTrue(patched.endswith('.navigationTitle("Test")\n'))
        self.assertNotIn('.searchable', patched)
        self.assertNotIn('.safeAreaBar', patched)
        with self.assertRaises(ValueError):
            card_search(patched)


if __name__ == '__main__':
    unittest.main()
