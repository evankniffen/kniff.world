"""Regression: an ordinary 45-minute authorized comedy recording cannot be
rejected just because the lexicon cannot label two jokes. Original fixtures."""
import pathlib,sys,time,unittest
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parents[1]/'runner'))
import story_arc, highlights as h, adaptive_story
from story_arc_v18 import LONG, INFO

TOPICS=[
 ('airport','luggage','carousel','terminal','pilot','passport'),
 ('bakery','croissant','oven','flour','baguette','baker'),
 ('museum','portrait','sculpture','gallery','curator','statue'),
 ('aquarium','octopus','tank','jellyfish','diver','seahorse'),
 ('library','novel','bookmark','librarian','shelf','magazine'),
 ('campground','tent','lantern','raccoon','campsite','backpack'),
 ('gymnasium','treadmill','dumbbell','locker','trainer','bench'),
 ('cinema','popcorn','projector','usher','ticket','screen'),
 ('garden','tomato','shovel','watering','seedling','wheelbarrow'),
 ('station','locomotive','conductor','platform','railway','trolley'),
 ('kitchen','blender','spatula','microwave','kettle','toaster'),
 ('beach','surfboard','sandcastle','lifeguard','towel','umbrella'),
 ('market','pineapple','cashier','basket','receipt','pumpkin'),
 ('office','printer','stapler','spreadsheet','desk','envelope'),
 ('zoo','penguin','giraffe','elephant','zookeeper','lemur'),
 ('garage','wrench','motorcycle','tire','socket','helmet'),
 ('arcade','joystick','pinball','token','cabinet','controller'),
 ('hotel','elevator','concierge','suitcase','pillow','reservation'),
 ('concert','microphone','drummer','guitar','speaker','stage'),
 ('classroom','chalkboard','pencil','notebook','lecturer','textbook'),
 ('theater','costume','curtain','actor','script','director'),
 ('farm','tractor','chicken','barn','farmer','haystack'),
 ('restaurant','menu','waiter','napkin','soup','dessert'),
 ('stadium','referee','scoreboard','bleachers','mascot','whistle'),
 ('park','squirrel','fountain','picnic','pond','bicycle'),
 ('hospital','reception','wheelchair','stethoscope','nurse','waiting'),
 ('salon','scissors','mirror','haircut','shampoo','comb'),
 ('boat','anchor','sailor','harbor','oar','lifeboat'),
 ('laundry','detergent','dryer','hamper','socks','washer'),
 ('workshop','hammer','sawdust','drill','wooden','toolbox'),
]
def noisy(punct=False):
    cues=[]
    for i,(place,obj1,obj2,obj3,obj4,obj5) in enumerate(TOPICS):
        lines=[
          f"Tell everyone about the {place} incident",f"The {obj1} had a handwritten label on its side",
          f"Everybody took the {obj1} instructions extremely seriously",
          f"Nobody noticed the label was sitting upside down beside the {obj2}",
          f"Someone arrived carrying a {obj3} under their jacket",
          f"The entire room went quiet when the {obj3} landed on the {obj2}",
          f"Eventually the {obj4} received a certificate for excellence",
          f"The {obj5} remained behind the door for the whole afternoon",
          f"Several witnesses recognized the {obj5} from the photo",
          f"An award ceremony took place next to the original {obj1}",
          f"The certificate had a picture of the {obj2} printed backward",
          f"Nobody volunteered to retrieve the {obj3} when the ceremony ended",
          f"That was my final afternoon at the {place}",
        ]
        for j,t in enumerate(lines):
            a=i*90+j*6.5
            cues.append((a,a+6.20,t+('?' if j==0 else '.') if punct else t.lower()))
    return cues

class AdaptiveTests(unittest.TestCase):
    def safe(self,cues,clips,maxlen,count):
        self.assertEqual(len(clips),count,[(round(q.start,1),round(q.length,1),q.reason) for q in clips])
        prev=0
        for q in clips:
            self.assertGreaterEqual(q.start,prev-1e-6)
            self.assertLessEqual(q.length,maxlen+1e-6)
            self.assertGreaterEqual(q.length,60)
            self.assertFalse(any(a+1e-6<q.start<b-1e-6 or a+1e-6<q.start+q.length<b-1e-6 for a,b,_ in cues))
            self.assertTrue(q.transcript)
            prev=q.start+q.length
    def test_45_min_unpunctuated_comedy(self):
        cues=noisy();start=time.monotonic();clips=story_arc.select(2700,120,8,cues,strategy='Comedy first')
        self.safe(cues,clips,120,8)
        self.assertTrue(all('adaptive_review_candidate' in q.quality_flags for q in clips))
        self.assertTrue(all('comedy' not in q.signals for q in clips))
        self.assertTrue(all('review_required' in q.quality_flags for q in clips))
        self.assertLess(time.monotonic()-start,6)
        print('45-minute unpunctuated regression:',len(clips),'clips, lengths',[round(q.length,1) for q in clips], 'selection',round(time.monotonic()-start,3),'s')
    def test_clean_punctuation_and_opening_setup(self):
        cues=noisy(True);clips=story_arc.select(2700,120,10,cues,strategy='Comedy first')
        self.safe(cues,clips,120,10)
        self.assertGreaterEqual(sum('Tell everyone' in q.transcript for q in clips),7)
        print('45-minute transcript with punctuation:',len(clips),'clips, setup retained',sum('Tell everyone' in q.transcript for q in clips))
    def test_fill_empty_and_partial_high_confidence(self):
        cues=LONG+[(a+120,b+120,t) for a,b,t in noisy(True)[:65]]
        clips=story_arc.select(570,120,5,cues,strategy='Comedy first')
        self.safe(cues,clips,120,5)
        self.assertTrue(any('maintenance plan' in q.transcript and 'comedy' in q.signals for q in clips))
        self.assertTrue(any('adaptive_review_candidate' in q.quality_flags for q in clips))
    def test_focus_and_hard_cap(self):
        cues=noisy(True);q=story_arc.select(2700,90,1,cues,strategy='Comedy first',focus_at=751)[0]
        self.assertLessEqual(q.start,751);self.assertGreaterEqual(q.start+q.length,751)
        self.assertLessEqual(q.length,90)
    def test_no_transcript_is_unscored(self):
        clips=story_arc.select(2700,120,5,[],strategy='Comedy first')
        self.assertEqual(len(clips),5)
        self.assertTrue(all(q.score is None and 'no_transcript' in q.quality_flags for q in clips))
        self.assertGreater(clips[-1].start,2000)
if __name__=='__main__':unittest.main()
