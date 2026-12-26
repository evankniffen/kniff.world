"""Review budget planning and same-file preservation under storage limits."""
import tempfile,pathlib,sys,subprocess,time
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parents[1]/'runner'))
import review_copy
MB=1024**2
with tempfile.TemporaryDirectory() as d:
    p=pathlib.Path(d)
    def mk(name,n):
        f=p/name
        with f.open('wb') as h:h.truncate(n)
        return f
    a=mk('a.mp4',10*MB);b=mk('b.mp4',2*MB);c=mk('c.mp4',12*MB)
    m={a.name:{'duration':35,'score':90},b.name:{'duration':12,'score':85},c.name:{'duration':30,'score':40,'quality_flags':['weak']}}
    full=review_copy.plan_budgets([a,b,c],m,24*MB,16*MB)
    assert full=={'a.mp4':10*MB,'b.mp4':2*MB,'c.mp4':12*MB},full
    limited=review_copy.plan_budgets([a,b,c],m,3*MB,16*MB)
    assert 'a.mp4' in limited and 'b.mp4' in limited and 'c.mp4' not in limited and sum(limited.values())<=3*MB,limited
    assert review_copy.plan_budgets([a,b],m,0,16*MB)=={}
    out,label=review_copy.make(a,p,12*MB)
    assert out==a and label=='Original render'
    capped=review_copy.plan_budgets([a,b,c],m,100*MB,8*MB);assert all(n<=8*MB for n in capped.values()) and capped[b.name]==2*MB
    print('REVIEW BUDGET PASS: original 10 MB preserved (V13 hard cap 7 MB), constrained storage prioritizes usable clean candidates, strict file/total caps.')
