"""Original speech fixtures. No external video, copied jokes, or viewer labels."""
import sys,pathlib,unittest,time
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parents[1]/'runner'))
import comedy,story_arc,highlights as h

# One self-contained conversational story, escalation, comic replies and
# concrete non-comic information. Same mechanic and bike throughout.
LONG=[
 (.15,5,'I took my bicycle to a repair shop to fix a squeaky brake.'),
 (5.2,9.8,'The mechanic asked whether I had ever cleaned the brake pads.'),
 (10,14.2,'I said I wash the whole bicycle whenever it rains.'),
 (14.5,18,'But then the mechanic said rain was not a maintenance plan.'),
 (18.1,19.6,'[Laughter]'),
 (19.9,25.6,'The reason is that grit on the brake pads wears down the metal rim.'),
 (25.9,30.8,'He showed me a little groove in the brake pad where the dirt was trapped.'),
 (31,36.1,'And I said the groove was obviously a dirt compartment.'),
 (36.3,39.6,'But he said my bicycle did not come with a storage unit.'),
 (39.7,41,'[Laughter]'),
 (41.2,46.5,'That means the brake pads need cleaning before the rim is damaged.'),
 (46.7,51.2,'The mechanic showed me how to wipe the brake pads with a clean cloth.'),
 (51.4,55.4,'And I asked him whether the cloth also came with a bicycle.'),
 (55.6,60.1,'But then he said he would sell me a cloth and throw in a bicycle for free.'),
 (60.2,62.2,'[Laughter]'),
 (62.4,68.1,'In the end I learned that a clean brake pad is cheaper than a new bicycle wheel.'),
 (68.3,71.6,'And he said the repair shop was finally closing.'),
 (73,78,'Moving on, the airport installed a completely different ticket system.'),
 (78.2,85,'The airline advertised additional flights to Alaska.'),
]
INFO=[
 (0,6,'Why do community gardens use compost to keep soil healthy?'),
 (6.2,12.4,'Compost contains organic matter that helps garden soil retain moisture.'),
 (12.6,18.8,'The reason is that organic matter creates tiny spaces within the soil.'),
 (19,25.8,'For example, soil with compost retains more water between watering sessions.'),
 (26,31.8,'The result is that plants experience less stress during a dry afternoon.'),
 (32,37.9,'Gardeners also put leaves on the garden beds as a layer of mulch.'),
 (38.2,44.9,'That means the mulch reduces evaporation and keeps the soil from becoming too hot.'),
 (45.1,51.7,'The compost provides nutrients and supports useful organisms within the soil.'),
 (52,59.8,'For example, decomposing leaves release nutrients gradually instead of all at once.'),
 (60,67,'In the end, compost helps garden soil retain moisture and recycle nutrients.'),
 (68,74,'Next topic, the city bus uses a different ticket system.'),
]
UNRELATED=[
 (a,b,t) for a,b,t in LONG[:5]
]+[(a+27,b+27,t.replace('bicycle','sandwich').replace('repair shop','cafeteria').replace('brake','bread').replace('mechanic','cook')) for a,b,t in LONG[:5]]

class ArcTests(unittest.TestCase):
 def safe(self,cues,clips,cap):
  prev=0
  for clip in clips:
   self.assertGreaterEqual(clip.start,prev-1e-7)
   self.assertLessEqual(clip.length,cap+1e-6)
   for a,b,t in cues:
    self.assertFalse(a+1e-6<clip.start<b-1e-6,(a,b,clip.start))
    self.assertFalse(a+1e-6<clip.start+clip.length<b-1e-6,(a,b,clip.start+clip.length))
   prev=clip.start+clip.length
 def test_contiguous_multibeat_story(self):
  old=comedy.select(90,90,5,LONG,profile='YouTube Shorts')
  new=story_arc.select(90,90,5,LONG)
  print('old:',[(round(x.length,2),x.reason) for x in old], 'new:',[(round(x.length,2),x.reason) for x in new])
  self.safe(LONG,new,90);self.assertEqual(len(new),1,new)
  q=new[0];self.assertGreaterEqual(q.length,60);self.assertLessEqual(q.start,.16)
  self.assertNotIn('airport',q.transcript)
  self.assertIn('maintenance plan',q.transcript);self.assertIn('storage unit',q.transcript)
  self.assertGreaterEqual(sum(x['kind']=='comic' for x in q.beat_timeline),2)
  self.assertGreaterEqual(sum(x['kind']=='content' for x in q.beat_timeline),1)
  self.assertGreater(q.length,max(x.length for x in old))
 def test_dry_banter_without_reaction_labels(self):
  cues=[(a,b,t) for a,b,t in LONG if t!='[Laughter]']
  new=story_arc.select(90,90,5,cues);self.safe(cues,new,90)
  self.assertEqual(len(new),1)
  self.assertGreaterEqual(new[0].length,60)
  self.assertGreaterEqual(sum(x['kind']=='comic' for x in new[0].beat_timeline),2)
 def test_multiple_distinct_sustained_stories(self):
  cues=LONG+[(a+100,b+100,t) for a,b,t in INFO]
  new=story_arc.select(190,90,5,cues);self.safe(cues,new,90)
  self.assertEqual(len(new),2,new)
  self.assertTrue(all(q.length>=60 for q in new))
  self.assertIn('bicycle',new[0].transcript)
  self.assertIn('compost',new[1].transcript)
 def test_long_information_not_mislabelled_comedy(self):
  new=story_arc.select(80,90,4,INFO);self.safe(INFO,new,80)
  self.assertTrue(new,new);q=new[0]
  self.assertGreaterEqual(q.length,55);self.assertNotIn('city bus',q.transcript)
  self.assertNotIn('comedy',q.signals);self.assertGreaterEqual(len(q.beat_timeline),3)
 def test_no_disconnected_padding(self):
  new=story_arc.select(85,90,4,UNRELATED);self.safe(UNRELATED,new,85)
  self.assertTrue(new);self.assertLess(new[0].length,45)
  self.assertIn('short_story_exception',new[0].quality_flags)
  self.assertFalse(new[0].beat_timeline)
 def test_hard_cap_and_no_promised_unfinished_story(self):
  for cap in (8,20,45,60,75,90,120):
   new=story_arc.select(90,cap,5,LONG)
   self.safe(LONG,new,cap)
   self.assertFalse(any('airport' in q.transcript and 'bicycle' in q.transcript for q in new),new)
  short=story_arc.select(20,90,2,LONG[:5]);self.safe(LONG[:5],short,20)
  self.assertTrue(short and short[0].length<=20)
 def test_long_source_latency(self):
  cues=[]
  for i in range(56): # 84 minutes; original synthetic repeated stories
   t=i*90
   cues.extend((a+t,b+t,txt.replace('bicycle',['bicycle','scooter','tricycle','motorcycle'][i%4])) for a,b,txt in LONG)
  begin=time.monotonic();new=story_arc.select(56*90,90,12,cues);elapsed=time.monotonic()-begin
  self.safe(cues,new,90)
  self.assertTrue(new);self.assertTrue(all(q.length>=55 for q in new),new)
  self.assertLess(elapsed,6.,elapsed)
  print(f'84-minute fixture selected in {elapsed:.3f}s, {len(new)} distinct sustained arcs')
if __name__=='__main__':unittest.main()
