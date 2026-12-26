"""Adversarial, deterministic narrative tests using entirely invented transcripts.

These validate observable cut safety and editorial ranking, not virality or the
absolute accuracy of an ASR transcript.
"""
import pathlib
import sys
import time
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / 'runner'))
import highlights as h


GENERIC_AND_PAYOFF = [
    (0,3,'Well you know what?'),
    (3.1,7,'I do not really know why he picked my name.'),
    (7.2,10,'Why do we move on to the next category?'),
    (14,18,'Why did the racing engine suddenly lose power?'),
    (18.2,24,'The fuel pump stopped delivering pressure because the filter was clogged.'),
    (24.3,29,'Once we replaced the fuel filter, the engine regained full power.'),
]
OVERLAP = [
    (0,7,'First we need to understand the issue.'),
    (5,11,'How do overlapping captions create obvious editing errors?'),
    (11.1,17,'The answer is that accurate speech boundaries prevent awkward cuts.'),
    (21,25,'How can bicycle riders check tire pressure reliably?'),
    (25.2,31,'Because cold tires measure lower, use the same gauge before each ride.'),
]
CONSEQUENCE = [
    (0,4,'How do car owners reduce fuel consumption?'),
    (4.1,9,'Drivers keep the correct tire pressure for their vehicle.'),
    (9.1,14,'Because underinflated tires increase rolling resistance, they burn extra fuel.'),
    (17.9,22,'Why does a battery need a working alternator?'),
    (22.2,27,'The alternator replenishes the battery during each journey.'),
]
MODERATE = [
    (0,4,'How can a printer avoid clogged ink nozzles?'),
    (4.2,10,'Because regular cleaning cycles dissolve dried ink, the printer stays reliable.'),
    (14,19,'So now the temperature rises after we close the cooling valve.'),
    (19.1,24,'Because the coolant flow slows, the temperature sensor detects overheating.'),
]

class WordGroups(list):
    """Shape of TimedCues, without loading the ASR or encoder."""
    def __init__(self, cues):
        super().__init__(cues)
        self.groups = []
        for a,b,t in cues:
            ws = t.split()
            self.groups.append([(a+(b-a)*i/len(ws),a+(b-a)*(i+1)/len(ws),w) for i,w in enumerate(ws)])


class NarrativeTests(unittest.TestCase):
    def assert_safe(self, clips, cues, target, duration):
        prior=0.
        source=h.normalize_cues(cues,duration)
        for clip in clips:
            stop=clip.start+clip.length
            self.assertGreaterEqual(clip.start,prior-1e-7)
            self.assertLessEqual(stop,duration+1e-7)
            self.assertGreater(clip.length,0)
            self.assertLessEqual(clip.length,target+1e-7)
            for a,b,_ in source:
                self.assertFalse(a+1e-7 < clip.start < b-1e-7, ('crossing start',clip,a,b))
                self.assertFalse(a+1e-7 < stop < b-1e-7, ('crossing end',clip,a,b))
            prior=stop

    def test_generic_questions_not_hook_or_payoff(self):
        for strategy in ('Best moments','More clips'):
            clips=h.select(31,16,10,GENERIC_AND_PAYOFF,strategy=strategy)
            self.assertEqual(len(clips),1)
            clip=clips[0]
            self.assert_safe(clips,GENERIC_AND_PAYOFF,16,31)
            self.assertGreaterEqual(clip.start,13.8)
            self.assertGreaterEqual(clip.start+clip.length,29)
            self.assertEqual(clip.title,GENERIC_AND_PAYOFF[3][2])
            self.assertEqual(clip.hook_text,GENERIC_AND_PAYOFF[3][2])
            self.assertTrue(GENERIC_AND_PAYOFF[-1][2] in clip.transcript)
            self.assertIn('setup and payoff',clip.reason)
            self.assertGreaterEqual(clip.score,75)
            self.assertLess(clip.score,100)
            self.assertEqual(set(clip.signals),{'hook','payoff','coherence','pacing','boundary'})
            self.assertTrue(all(isinstance(v,int) and 0<=v<=100 for v in clip.signals.values()))

    def test_overlapping_subtitles_do_not_slice_speech(self):
        for strategy in ('Best moments','More clips'):
            clips=h.select(33,16,10,OVERLAP,strategy=strategy)
            self.assert_safe(clips,OVERLAP,16,33)
            self.assertTrue(clips)
            self.assertTrue(any('bicycle riders' in c.transcript for c in clips))
            self.assertFalse(any(c.start>5 and c.start<11 for c in clips))
        self.assertEqual(h.select(11,8,5,OVERLAP[:2]),[])

    def test_narrative_continuation_must_be_preserved(self):
        clips=h.select(29,16,5,CONSEQUENCE)
        self.assert_safe(clips,CONSEQUENCE,16,29)
        self.assertEqual(len(clips),2)
        self.assertIn(CONSEQUENCE[2][2],clips[0].transcript)
        self.assertGreaterEqual(clips[0].start+clips[0].length,14)
        limited=CONSEQUENCE[:2]+[(9.1,22,CONSEQUENCE[2][2])]
        clips=h.select(24,12,5,limited)
        self.assert_safe(clips,limited,12,24)
        self.assertTrue(all(c.score is None for c in clips))
        self.assertTrue(any('continuation_follows' in c.quality_flags for c in clips))

    def test_continuous_unpunctuated_speech_exceeds_target(self):
        long=[(i*2,(i+1)*2,'the ongoing explanation has more details') for i in range(20)]
        for mode in ('Highlights','Sequential'):
            self.assertEqual(h.select(40,12,10,long,mode=mode),[])
        separate=long+[(44,48,'How do photographers measure exposure before shooting?'),
                        (48.2,54,'The exposure meter identifies the needed shutter speed and aperture.')]
        clips=h.select(56,14,5,separate)
        self.assert_safe(clips,separate,14,56)
        self.assertEqual(len(clips),1)
        self.assertGreaterEqual(clips[0].start,43.8)
        self.assertNotIn('ongoing explanation',clips[0].transcript)

    def test_question_only_is_review_not_highlight(self):
        q=[(0,11,'Why does the exposure meter require calibration before important outdoor photography?')]
        clips=h.select(13,12,3,q)
        self.assertEqual(len(clips),1)
        self.assert_safe(clips,q,12,13)
        self.assertIsNone(clips[0].score)
        self.assertIn('unanswered_ending',clips[0].quality_flags)
        self.assertIn('review_required',clips[0].quality_flags)
        self.assertEqual(clips[0].hook_text,'')

    def test_pause_and_word_alignment_confidence(self):
        cues=[(0,3.5,'Why do aluminum bicycles use'),
              (3.5,7,'special weld reinforcement in the joints'),
              (8.5,13,'The reinforcement prevents fatigue cracks over long rides')]
        clips=h.select(16,16,3,cues)
        self.assert_safe(clips,cues,16,16)
        self.assertTrue(clips)
        self.assertIn('pause_inferred_ending',clips[0].quality_flags)
        self.assertLess(clips[0].boundary_confidence,80)
        normal=h.select(31,16,3,GENERIC_AND_PAYOFF)[0]
        accurate=h.select(31,16,3,WordGroups(GENERIC_AND_PAYOFF))[0]
        self.assertGreater(accurate.boundary_confidence,normal.boundary_confidence)
        self.assertNotIn('coarse_caption_boundaries',accurate.quality_flags)

    def test_strategy_changes_editorial_gate_not_boundaries(self):
        best=h.select(26,16,5,MODERATE)
        more=h.select(26,16,5,MODERATE,strategy='More clips')
        self.assertEqual(len(best),1)
        self.assertEqual(len(more),2)
        self.assert_safe(best,MODERATE,16,26)
        self.assert_safe(more,MODERATE,16,26)
        added=more[-1]
        self.assertLess(added.score,best[0].score)
        self.assertIn('context_dependent_opening',added.quality_flags)
        self.assertIn('review_required',added.quality_flags)
        self.assertEqual(added.hook_text,'')

    def test_short_mode_and_silent_source(self):
        aligned=[(.1,2.7,'One.'),(3.1,5.8,'Two.')]
        clips=h.select(7,3,2,aligned,mode='Sequential')
        self.assertEqual(len(clips),2)
        self.assert_safe(clips,aligned,3,7)
        self.assertTrue(all(c.score is None and 'review_required' in c.quality_flags for c in clips))
        self.assertEqual(h.select(13,8,3,[(0,12,'One long indivisible source cue.')]),[])
        silent=h.select(28,10,3,[])
        self.assertEqual(len(silent),3)
        self.assertTrue(all(c.score is None and c.boundary_confidence is None and 'no_transcript' in c.quality_flags for c in silent))

    def test_chronological_dedup_and_malformed_cues(self):
        repeated=GENERIC_AND_PAYOFF+[(a+36,b+36,t) for a,b,t in GENERIC_AND_PAYOFF]
        clips=h.select(70,16,12,repeated)
        self.assertEqual(len(clips),1)
        self.assert_safe(clips,repeated,16,70)
        broken=[None,(1,),(float('inf'),2,'bad'),(3,2,'backwards'),(-1,2,'Okay.')]
        self.assertEqual(h.normalize_cues(broken,5),[(0.,2.,'Okay.')])
        self.assertEqual(h.select(float('nan'),8,2,[]),[])

    def test_multi_hour_candidate_budget(self):
        # More than 3 hours of repeated and distinct moments. The exact
        # performance depends on machine speed; enforce only a generous bound.
        prompts=[
            ('printer ink nozzles','cleaning cycles dissolve dry ink'),
            ('bicycle tire pressure','consistent gauge measurements help avoid punctures'),
            ('sourdough baking temperature','balanced oven temperature preserves crust texture'),
            ('solar panel output','unobstructed sunlight generates consistent electricity'),
            ('camera lens exposure','aperture calibration prevents washed out photographs'),
        ]
        cues=[]
        for i in range(800):
            t=i*14.; subject,answer=prompts[i%len(prompts)]
            cues.extend([(t,t+3.8,f'Why should technicians carefully check {subject}?'),
                         (t+4,t+8.2,f'The primary reason is that {answer}.'),
                         (t+8.4,t+11.8,f'Because {answer}, testing improves the result.')])
        start=time.monotonic()
        clips=h.select(11200,30,20,cues)
        elapsed=time.monotonic()-start
        self.assertLess(elapsed,20.0)
        self.assertTrue(2<=len(clips)<=20)
        self.assert_safe(clips,cues,30,11200)
        self.assertTrue(all(c.score is not None for c in clips))


if __name__=='__main__':
    unittest.main()
