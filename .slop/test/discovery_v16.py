#!/usr/bin/env python3
"""Regression coverage for grounded discovery copy and all native caption styles."""
import pathlib
import re
import sys
import tempfile
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / 'runner'))
import clipper
import publishing
import slop


TIRE = (
    'Why do racing drivers check tire pressure? '
    'Correct tire pressure keeps the tires gripping the road consistently. '
    'That means drivers can brake safely near the limit without losing traction.'
)
FIXTURE = 'Fake celebrity destroys car | Unrelated Awards Event'
QUALIFIED = (
    'The battery lasted eight hours during our controlled test. '
    'It did not last eight hours during our uncontrolled test. '
    'The display remained bright in direct sunshine.'
)


class DiscoveryCopy(unittest.TestCase):
    def test_grounded_search_phrase_all_profiles(self):
        for name in publishing.PROFILES:
            with self.subTest(profile=name):
                result = publishing.editorial_copy(
                    TIRE, FIXTURE, 'Fictional crash footage', profile=name,
                    disclosure='Paid partnership', affiliate_url='https://example.com/ref')
                self.assertEqual(result['title'], 'Why do racing drivers check tire pressure?')
                self.assertIn(result['description'], TIRE)
                self.assertIn('#TirePressure', result['hashtags'])
                self.assertIn('#RacingDrivers', result['hashtags'])
                self.assertLessEqual(len(result['hashtags'].split()), 4)
                self.assertTrue(result['post_caption'].startswith('Paid partnership\n\n'))
                self.assertIn('https://example.com/ref', result['post_caption'])
                self.assertNotRegex(result['post_caption'].lower(), r'celebrity|awards event|fictional|#viral|#trending|#fyp')
                self.assertEqual(len(result['hashtags'].split()), len(set(result['hashtags'].casefold().split())))

    def test_no_skipped_correction_and_no_unrelated_metadata(self):
        for name in publishing.PROFILES:
            result = publishing.editorial_copy(QUALIFIED, FIXTURE, profile=name)
            self.assertIn(result['description'].rstrip('…'), QUALIFIED)
            self.assertNotIn('battery lasted eight hours', result['title'].casefold())
            if 'controlled test' in result['description'] and 'direct sunshine' in result['description']:
                self.assertIn('It did not last', result['description'])
            self.assertNotRegex(result['post_caption'].lower(), r'celebrity|awards event|#during|#eight')
        low = publishing.editorial_copy('Well, you know what? I do not really know.', FIXTURE, profile='YouTube Shorts')
        self.assertEqual(low['title'], 'Authorized highlight')
        self.assertEqual(low['hashtags'], '#Shorts')
        self.assertTrue(low['copy_flags'])
        silent = publishing.editorial_copy('', FIXTURE, profile='YouTube Shorts')
        self.assertEqual(silent['title'], 'Authorized highlight')
        self.assertTrue(silent['copy_flags'])

    def test_comedy_premise_only_and_disclosures(self):
        premise = 'I went to a fancy restaurant with my roommate.'
        transcript = premise + ' The waiter offered an upgrade. The water cost more than rent.'
        for name in publishing.PROFILES:
            result = publishing.comedy_copy(
                premise, transcript, 'Water costs more than rent',
                'The punchline is rent', 'Affiliate disclosure', 'https://example.com/ref', name)
            self.assertEqual(result['description'], premise)
            self.assertIn('#FancyRestaurant', result['hashtags'])
            self.assertTrue(result['post_caption'].startswith('Affiliate disclosure'))
            self.assertIn('https://example.com/ref', result['post_caption'])
            self.assertNotRegex(result['post_caption'].casefold(), r'\bwater\b|\brent\b|\bupgrade\b')
        invalid = publishing.comedy_copy('A made-up premise', transcript, FIXTURE)
        self.assertEqual(invalid['title'], 'Authorized highlight')
        self.assertTrue(invalid['copy_flags'])


def read_ass(path):
    rows=[]
    for line in path.read_text(encoding='utf-8').splitlines():
        if not line.startswith('Dialogue:'): continue
        parts=line.split(',',9)
        if parts[3]=='Caption':
            rows.append((parts[1],parts[2],parts[9]))
    return rows


class NativeCaptions(unittest.TestCase):
    def test_real_word_timing_punchline_stays_hidden_and_pause_clear(self):
        # Original synthetic transcript: source ASR boundary follows the
        # first word; it must not create a spurious one-word flash.
        cues=clipper.TimedCues()
        cues.append_spans([(.1,.3,' My')])
        cues.append_spans([(.3,.6,' calendar'),(.6,.95,' disappeared.')])
        cues.append_spans([(1.50,1.72,' It'),(1.72,2.2,' retired.')])
        with tempfile.TemporaryDirectory() as td:
            d=pathlib.Path(td)
            for name in publishing.PROFILES:
                path=d/'clip.ass'
                with self.subTest(profile=name):
                    self.assertTrue(clipper.ass_file(path,cues,0,2.5,'Native','','',name,reveal=True))
                    rows=read_ass(path)
                    self.assertEqual(rows[0][:2],('0:00:00.10','0:00:00.30'))
                    self.assertIn(r'{\alpha&HFF&}calendar',rows[0][2])
                    self.assertTrue(any(end=='0:00:00.95' for _,end,_ in rows))
                    self.assertTrue(any(start=='0:00:01.50' for start,_,_ in rows))
                    for start,end,content in rows:
                        if 'retired.' in content and start<'0:00:01.72':
                            self.assertIn(r'{\alpha&HFF&}retired.',content)
                    self.assertTrue(any(start=='0:00:01.72' and 'retired.' in content for start,_,content in rows))
                    self.assertTrue(all(left[1]<=right[0] for left,right in zip(rows,rows[1:])))
            srt=d/'clip.srt'
            self.assertTrue(slop.write_srt(srt,cues,0,2.5))
            data=srt.read_text(encoding='utf-8')
            self.assertIn('00:00:00,100 --> 00:00:00,300',data)
            self.assertIn('00:00:01,500 --> 00:00:02,200',data)
            self.assertIn('It retired.',data)
            self.assertNotIn('\\alpha',data)

    def test_overlapping_caption_cards_do_not_stack_in_any_style(self):
        cues=[(.1,1.8,'First sentence.'),(.7,2.4,'Second sentence.'),(2.39,3.2,'Third sentence.')]
        with tempfile.TemporaryDirectory() as td:
            p=pathlib.Path(td)/'clip.ass'
            for name in publishing.PROFILES:
                for style in ('Native','Bold','Clean','Yellow'):
                    with self.subTest(profile=name,style=style):
                        clipper.ass_file(p,cues,0,3,'Native' if style=='Native' else style,'','',name)
                        rows=read_ass(p)
                        self.assertTrue(rows)
                        self.assertEqual(rows[-1][1],'0:00:03.00')
                        self.assertTrue(all(row[0]<row[1] for row in rows))
                        self.assertTrue(all(left[1]<=right[0] for left,right in zip(rows,rows[1:])))


if __name__=='__main__':
    unittest.main()
