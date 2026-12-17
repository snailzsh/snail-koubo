"""离线集成测试。仅使用合成音画和标明为模拟的审核数据，不调用 ASR 或浏览器。"""
import argparse
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

SCRIPTS = Path(__file__).resolve().parents[1] / "skills/snail-koubo/scripts"
REVIEW = SCRIPTS.parent / "engine/review"


def load(path):
    return json.loads(path.read_text(encoding="utf-8"))


def run(*args, cwd=None, reject=False):
    result = subprocess.run(args, cwd=cwd, text=True, encoding="utf-8", capture_output=True)
    if bool(result.returncode) != reject:
        raise AssertionError(f"退出码 {result.returncode} 不符合预期\n{result.stdout}\n{result.stderr}")
    return result.stdout


def fixture(root):
    """构造两个短句，第一句重复一个字，第二句含有意义的连接词和同音错字。"""
    video, base = root / "模拟 口播.mp4", root / "剪口播"
    transcript, analysis, review = [base / d for d in ("1_转录", "2_分析", "3_审核")]
    for directory in (transcript, analysis, review):
        directory.mkdir(parents=True)
    phrases = []
    tones = []
    for start, text in [(100, "先去去看一下"), (3200, "然后再来告素我")]:
        words = []
        for i, char in enumerate(text):
            t = start + 360 * i
            words.append({"text": char, "start_time": t, "end_time": t + 270})
            hz = 340 + 43 * len(tones)
            tones.append(f"between(t,{t/1000},{(t+270)/1000})*0.18*sin(2*PI*{hz}*t)")
        phrases.append({"text": text, "words": words})
    run("ffmpeg", "-v", "error", "-n", "-f", "lavfi", "-i", "testsrc2=s=180x320:r=30:d=6",
        "-f", "lavfi", "-i", "aevalsrc='" + "+".join(tones) + "':s=48000:d=6",
        "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", video)
    mock = transcript / "volcengine_v3_result.json"
    mock.write_text(json.dumps({"_test_only": True, "result": {"utterances": phrases}}), encoding="utf-8")
    run("node", REVIEW / "scripts/generate_subtitles.js", mock, cwd=transcript)
    words = load(transcript / "subtitles_words.json")
    index = {w["text"]: i for i, w in enumerate(words)}
    assert words[1]["text"] == words[2]["text"] == "去"
    selected = [1, index[""], index["然"], index["后"]]
    (analysis / "auto_selected.json").write_text(json.dumps(selected), encoding="utf-8")
    # 用真实上游导出函数建立仅供此测试的回执。模拟审核者撤销了对“然后”和静音的预选。
    run("node", "-e", r"""
const [scripts, video, words, position] = process.argv.slice(1);
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const bundle = require(path.join(scripts, 'lib/export_bundle.js'));
const opts = {preserveNaturalPauses:true};
const duplicate = JSON.parse(fs.readFileSync(words, 'utf8'))[1];
const cut = require(path.join(scripts, 'lib/fcpxml.js')).buildFcpxml({
  videoFile:video, deleteList:[duplicate], silencePeriods:[], cutOpts:opts
});
const file = fs.realpathSync(video), {size,mtimeMs} = fs.statSync(file);
const fingerprint = crypto.createHash('sha256').update([file,size,mtimeMs].join('\0')).digest('hex');
bundle.commitRoughCutExportBundle({
  fcpxmlPath:cut.outputPath, fcpxmlBytes:cut.xml, reviewLogPath:path.resolve('review_log.json'),
  reviewLog:{
    _test_only:true, video:cut.baseName, engineVersion:cut.engineVersion,
    mode:'explicit-selection-safe', opts, source:{path:file,size,mtimeMs,fingerprint,...cut.mediaMeta},
    integrity:{unselectedWordCutRiskCount:0,unselectedWordCutRisks:[]},
    finalSelected:[1], finalKeeps:cut.finalKeeps,
    textAuthority:{version:1,kind:'review-export',wordsSha256:bundle.sha256File(words),
      deletedWordIndices:[1], corrections:{global:{},local:{},occurrences:[
        {startIdx:+position,endIdx:+position,from:'素',to:'诉'}
      ]}}
  }
});
""", REVIEW / "scripts", video, transcript / "subtitles_words.json", str(index["素"]), cwd=review)
    return video, base


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--work", type=Path, required=True, help="每次在指定路径下新建测试目录，保留测试结果")
    args = parser.parse_args()
    args.work.mkdir(parents=True, exist_ok=True)
    root = Path(tempfile.mkdtemp(prefix="mock-", dir=args.work.resolve()))
    print(f"模拟测试目录 {root}", flush=True)
    video, base = fixture(root)
    run("node", Path(__file__).with_name("review.cjs").resolve(), root)
    run("bash", REVIEW / "scripts/run_transcribe.sh", video, base, "--flash", reject=True)
    cli = [sys.executable, "-B", SCRIPTS / "koubo.py"]
    run(*cli, "filter", base)
    filtered = load(base / "2_分析/words_only.json")
    words = load(base / "1_转录/subtitles_words.json")
    assert "".join(words[i]["text"] for i in filtered) == "去然后"
    assert not any(words[i]["isGap"] for i in filtered)
    run(*cli, "filter", base, reject=True)
    project = root / "test project"
    run(*cli, "init", project)
    run(*cli, "init", project, reject=True)
    assert (project / "src/Root.tsx").is_file()
    run(*cli, "prepare", video, project)
    run(*cli, "prepare", video, project, reject=True)
    # 还原已审删除字必须被拦截，不能只检查词表是否存在。
    altered = shutil.copytree(project, root / "模拟私改删词")
    script = altered / "_cut/script.txt"
    text = script.read_text(encoding="utf-8")
    assert "[去]" in text
    script.write_text(text.replace("[去]", "去", 1), encoding="utf-8")
    run(*cli, "cut", altered, reject=True)
    assert not (altered / "_cut/edl.json").exists()
    run(*cli, "cut", project)
    run(*cli, "cut", project, reject=True)
    cut = project / "_cut"
    subs, edl = load(cut / "subs.json"), load(cut / "edl.json")
    assert "".join(s[2] for s in subs) == "先去看一下然后再来告诉我", subs
    assert all(0 <= s[0] < s[1] for s in subs) and all(a[1] <= b[0] for a, b in zip(subs, subs[1:]))
    assert 0 < edl["frames"] < 6 * edl["fps"]
    # 删字中点必须真的从音画时间轴中移除，不能仅隐藏字幕。
    assert all(not seg["from"] <= 0.6 * edl["fps"] < seg["to"] for seg in edl["segs"])
    # 不能拿未生成、已被替换的预览冒充本次确认版本。
    run(*cli, "finalize", project, "--approved", reject=True)
    run(*cli, "preview", project)
    swapped = shutil.copytree(project, root / "模拟替换预览")
    with (swapped / "preview.mp4").open("ab") as out:
        out.write(b"changed")
    run(*cli, "finalize", swapped, "--approved", reject=True)
    run(*cli, "preview", project, reject=True)
    assert (project / "preview.mp4").stat().st_size > 0
    run(*cli, "finalize", project, reject=True)
    assert not (project / "_cut/ready.json").exists()
    run(*cli, "finalize", project, "--approved")
    run(sys.executable, "-B", SCRIPTS.parent / "engine/edit/skills/behind-word-viz/scripts/make_data.py", project)
    assert "先去看一下" in (project / "src/data.ts").read_text(encoding="utf-8")
    assert "behind-word" in run(*cli, "styles")
    target = root / "style-job"
    run(*cli, "handoff", project, "--style", "no-such-style", "--out", target, reject=True)
    run(*cli, "handoff", project, "--style", "behind-word", "--out", target)
    bundle = load(target / "handoff.json")
    assert bundle["style"] == "behind-word" and (target / "STYLE.md").is_file()
    assert bundle["frames"] == edl["frames"] and bundle["subtitles"] == subs
    assert (target / bundle["video"]).samefile(project / "public/aroll_c1.mp4")
    run(*cli, "handoff", project, "--style", "behind-word", "--out", target, reject=True)
    # 只动隔离副本。扩展指引不得重新生成或改变剪辑和字幕。
    copy = shutil.copytree(SCRIPTS.parent, root / "sample-skill", ignore=shutil.ignore_patterns(".env*", "__pycache__", "node_modules"))
    look = copy / "styles/test-outline"
    look.mkdir()
    (look / "STYLE.md").write_text("# 测试提纲\n沿用剪后字幕，核对口播时间。\n", encoding="utf-8")
    other_cli = [sys.executable, "-B", copy / "scripts/koubo.py"]
    assert "test-outline" in json.loads(run(*other_cli, "styles"))
    other = root / "test-outline"
    run(*other_cli, "handoff", project, "--style", "test-outline", "--out", other)
    second = load(other / "handoff.json")
    assert second["style"] == "test-outline"
    assert bundle.keys() == second.keys()
    assert {key for key in bundle if bundle[key] != second[key]} == {"title", "style"}
    damaged = shutil.copytree(base, root / "模拟损坏记录")
    with (damaged / "3_审核/review_log.json").open("a", encoding="utf-8") as stream:
        stream.write(" ")
    run("node", SCRIPTS / "review.cjs", "read", REVIEW, damaged, video, reject=True)
    run("node", SCRIPTS / "review.cjs", "read", REVIEW, base, project / "public/aroll_c1.mp4", reject=True)
    print(f"离线测试通过，保留 {edl['frames']} 帧，{len(subs)} 条字幕。未测试真实转录或最终包装。")


if __name__ == "__main__":
    main()
