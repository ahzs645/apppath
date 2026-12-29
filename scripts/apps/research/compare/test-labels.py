"""Checks for the stroke coverage measurement. No app screenshots needed."""
import importlib
import unittest
import numpy as np

measure = importlib.import_module('measure-labels')


class ContrastTests(unittest.TestCase):
    def test_gradient(self):
        # Identical light strokes on two different dark backdrops.
        rect = [0, 0, 30, 24, 'white']
        readings = []
        for plane in [np.full((72, 90), 50.), np.tile(np.linspace(12, 110, 90), (72, 1))]:
            image = np.repeat(plane[..., None], 3, axis=2)
            image[25:47, 34:51] += 130
            box, area, peak = measure.bounds(image, rect, 3, luma=True, local=True)
            self.assertTrue(measure.margins_clear(box, rect, 3))
            self.assertAlmostEqual(peak, 130)
            self.assertAlmostEqual(area, 22 * 17)
            readings.append(box.tolist())
        self.assertEqual(readings, [[34, 25, 17, 22]] * 2)

    def test_tinted_strokes_and_clipped_margin(self):
        rect = [0, 0, 12, 20, 'blue']
        image = np.full((60, 36, 3), 255.)
        image[5:29, 8:16] = [0, 136, 255]
        expected = [8, 5, 8, 24]
        for luma in (True, False):
            box, area, _ = measure.bounds(image, rect, 3, luma=luma)
            self.assertEqual(box.tolist(), expected)
            self.assertAlmostEqual(area, 8 * 24)
            self.assertFalse(measure.margins_clear(box, rect, 3))

    def test_missing_letters(self):
        with self.assertRaisesRegex(ValueError, 'Low contrast'):
            measure.bounds(np.ones((27, 30, 3)), [0, 0, 10, 9], 3, luma=True)


if __name__=='__main__':
    unittest.main()
