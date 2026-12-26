"""Check the documented F-Droid recommendation model, not client behavior."""

import unittest


def recommended(codes, ceiling):
    """Select the highest compatible version at or below the suggested code."""
    return max(code for code in codes if code <= ceiling)


class RecommendationModelTests(unittest.TestCase):
    stable_codes = (108, 109, 110, 111)
    test_codes = (112, 113, 114, 115)

    def test_fixed_stable_ceiling_keeps_each_abi_on_stable(self):
        for stable, candidate in zip(self.stable_codes, self.test_codes):
            with self.subTest(stable=stable, candidate=candidate):
                self.assertEqual(recommended([stable], 111), stable)
                self.assertEqual(recommended([stable, candidate], 111), stable)

    def test_raised_ceiling_can_recommend_a_test_build(self):
        for stable, candidate in zip(self.stable_codes, self.test_codes):
            with self.subTest(stable=stable, candidate=candidate):
                self.assertEqual(recommended([stable, candidate], 115), candidate)


if __name__ == "__main__":
    unittest.main()
