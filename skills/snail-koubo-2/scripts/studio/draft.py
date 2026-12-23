"""Create a standalone local draft. No writes inside the editor's library."""
from pathlib import Path
import json, sys, subprocess, uuid
import pyJianYingDraft as jy

root = Path(sys.argv[1]).resolve()
source = json.loads((root / "分镜.json").read_text())
master = json.loads(Path(source["handoff"]).read_text())
name = "蜗牛口播-" + root.name
draft = jy.DraftFolder(str(root)).create_draft(name,1080,1920,30)
video = draft.append_track(jy.TrackSpec(jy.TrackType.video,"画面 · 分镜"))
voice = draft.append_track(jy.TrackSpec(jy.TrackType.audio,"原声"))
text = draft.append_track(jy.TrackSpec(jy.TrackType.text,"中文字幕"))
movie = root / "无字幕画面.mp4"
wave = root / "原声.wav"
subprocess.run(["ffmpeg","-nostdin","-v","error","-n","-i",str(movie),"-vn","-map","0:a:0",
                "-af","apad=pad_dur=0.08","-ar","48000","-c:a","pcm_s24le",str(wave)],check=True)
v = jy.VideoMaterial(str(movie))
a = jy.AudioMaterial(str(wave))
def us(frame):
    return round(frame*1_000_000/30)
def span(start,end):
    return jy.Timerange(us(start),us(end)-us(start))
# MediaInfo reports milliseconds for some frame rates.
if abs(v.duration - us(master["frames"])) <= 1000:
    v.duration=us(master["frames"])
rows = json.loads((root/"剪点.json").read_text())
for start,end in rows:
    t=span(start,end)
    draft.add_segment(jy.VideoSegment(v,t,source_timerange=t,volume=0),video)
    draft.add_segment(jy.AudioSegment(a,t,source_timerange=t),voice)
cues=0
for start,end,line in master["subtitles"]:
    start,end=round(start*30),min(master["frames"],round(end*30))
    if end<=start or not source.get("exportCaptions",True):
        continue
    draft.add_segment(jy.TextSegment(line,span(start,end),
        style=jy.TextStyle(size=7,bold=True,align=1,auto_wrapping=True,max_line_width=.86),
        clip_settings=jy.ClipSettings(transform_y=-.62),border=jy.TextBorder(width=25)),text)
    cues+=1
draft.save()
folder = root/name
meta = folder/"draft_meta_info.json"
data=json.loads(meta.read_text())
data.update(draft_name=name, draft_id=str(uuid.uuid4()).upper(), draft_fold_path=str(folder),
            draft_root_path=str(root),tm_duration=us(master["frames"]))
meta.write_text(json.dumps(data,ensure_ascii=False,indent=2))
content=json.loads((folder/"draft_content.json").read_text())
counts={track["type"]:len(track["segments"]) for track in content["tracks"]}
if [counts.get(k,0) for k in ["video","audio","text"]] != [len(rows),len(rows),cues] or content["duration"]!=us(master["frames"]):
    raise RuntimeError("剪映草稿轨道或时长异常")
print(json.dumps(counts))
