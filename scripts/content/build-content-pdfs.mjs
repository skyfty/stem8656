#!/usr/bin/env node
/**
 * Render the printable course guides as searchable A4 PDFs through Chromium.
 * This is a maintainer tool. Production initialization uses the generated files.
 */
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { chromium } from 'playwright';

const root = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../..',
);
const contentDirectory = path.join(root, 'apps/api/prisma/content');
const catalog = JSON.parse(
  readFileSync(path.join(contentDirectory, 'catalog.json'), 'utf8'),
);
const outputDirectory = path.join(contentDirectory, 'assets/pdfs');
const themes = {
  ai: ['#6D3BB5', '#F4EDFF'],
  cpp: ['#2F67B3', '#EAF2FC'],
  python: ['#0B7892', '#E8F6F8'],
  scratch: ['#D9553F', '#FFF0E8'],
};

function escape(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function fontFiles() {
  const candidates = [
    process.env.CONTENT_FONT_PATH,
    'C:/Windows/Fonts/simhei.ttf',
    '/usr/share/fonts/truetype/noto/NotoSansCJK-Regular.ttf',
  ].filter(Boolean);
  const found = candidates.find((candidate) => existsSync(candidate));
  if (!found) {
    throw new Error('Set CONTENT_FONT_PATH to a Chinese TrueType font.');
  }
  const bold =
    process.env.CONTENT_FONT_BOLD_PATH ||
    found.replace(/Regular\.ttf$/i, 'Bold.ttf');
  return {
    bold: existsSync(bold) ? bold : found,
    regular: found,
  };
}

const fontFilesToEmbed = fontFiles();
const embeddedFont = pathToFileURL(fontFilesToEmbed.regular).href;
const embeddedBoldFont = pathToFileURL(fontFilesToEmbed.bold).href;

function shell(title, course, page, content) {
  const [accent, pale] = themes[course.path];
  return `<section class="sheet" style="--accent:${accent};--pale:${pale}">
    ${content}
    <footer>
      <span>${escape(title)} · 内容版本 ${escape(catalog.version)}</span>
      <b>${page}</b>
    </footer>
  </section>`;
}

function documentHtml(title, course, sheets) {
  return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><title>${escape(title)}</title>
<meta name="author" content="${escape(catalog.editorialTeam)}">
<style>
@font-face{font-family:CourseText;src:url("${embeddedFont}");font-weight:400}
@font-face{font-family:CourseText;src:url("${embeddedBoldFont}");font-weight:700}
@page{size:A4;margin:0}
*{box-sizing:border-box}
html,body{margin:0;padding:0;color:#15233b;font-family:CourseText,"Microsoft YaHei",sans-serif}
.sheet{position:relative;width:210mm;height:297mm;padding:20mm 21mm 25mm;overflow:hidden;page-break-after:always;background:#fff}
.sheet:last-child{page-break-after:auto}
.sheet:before{content:"";position:absolute;left:0;top:0;width:5mm;height:33mm;background:var(--accent)}
.eyebrow{color:#526178;font-size:9pt;letter-spacing:.08em;margin:0 0 3mm}
h1{font-size:25pt;line-height:1.32;margin:0 0 5mm;font-weight:650}
h2{font-size:15pt;line-height:1.35;margin:7mm 0 3mm;font-weight:650}
h3{font-size:11pt;margin:4.5mm 0 1.5mm;font-weight:650}
p{font-size:10.5pt;line-height:1.72;margin:0 0 3mm}
.lead{font-size:11pt;line-height:1.75}
.tag{display:inline-block;background:var(--pale);color:var(--accent);border-radius:999px;padding:1.4mm 4mm;font-size:9pt;margin:0 0 4mm}
.meta{display:flex;gap:3mm;background:#f1f5fa;border:1px solid #d5dfeb;border-radius:3mm;padding:4mm;margin:5mm 0;font-size:9.5pt}
.meta span{flex:1}
.box{background:#f3f7fb;border:1px solid #d6e0eb;border-radius:3mm;padding:4mm 5mm;margin:5mm 0;font-size:9.8pt;line-height:1.7}
.box strong{color:var(--accent)}
.bullet{padding-left:5mm;position:relative;margin:2mm 0;line-height:1.65;font-size:10.3pt}
.bullet:before{content:"·";position:absolute;left:0;color:var(--accent);font-weight:700}
.write{height:17mm;border-bottom:1px solid #cbd7e4;margin:1mm 0 3mm}
.steps{counter-reset:step;margin:3mm 0}
.step{counter-increment:step;position:relative;padding-left:10mm;margin:0 0 3.8mm;line-height:1.62;font-size:10.2pt}
.step:before{content:counter(step);position:absolute;left:0;top:0;width:6mm;height:6mm;border-radius:50%;background:var(--accent);color:white;text-align:center;line-height:6mm;font-size:8.5pt}
.check{display:flex;gap:5mm;margin-top:2mm}
.check span{flex:1}
footer{position:absolute;left:21mm;right:21mm;bottom:10mm;border-top:1px solid #d5dfeb;padding-top:2mm;color:#617087;font-size:8pt;display:flex;justify-content:space-between}
footer b{font-weight:400}
</style></head><body>${sheets.join('')}</body></html>`;
}

function handbook(course) {
  const title = `${course.title} · 学习手册`;
  const sheets = [
    shell(
      title,
      course,
      1,
      `<p class="eyebrow">${escape(course.subject)} / ${escape(course.level)}</p>
       <h1>${escape(title)}</h1>
       <p class="lead">${escape(course.summary)}</p>
       <div class="meta"><span>适用学段：${escape(course.age)}</span><span>建议课时：${course.clockHours}</span><span>内容版本：${escape(catalog.version)}</span></div>
       <h2>开始前需要准备</h2>
       ${course.prerequisites.map((item) => `<div class="bullet">${escape(item)}</div>`).join('')}
       <h2>学习完成时能够做到</h2>
       ${course.goals.map((item) => `<div class="bullet">${escape(item)}</div>`).join('')}
       <div class="box"><strong>建议学习方法</strong><br>先预测结果，再动手验证；遇到错误时记录输入、预期和实际结果。每完成一个章节，保留一次可运行成果和一条修改说明。</div>`,
    ),
    ...course.chapters.map((chapter, index) =>
      shell(
        title,
        course,
        index + 2,
        `<p class="eyebrow">第 ${index + 1} 章 / 共 ${course.chapters.length} 章</p>
         <h1>${escape(chapter.title)}</h1>
         <div class="box"><strong>关键概念</strong>　${escape(chapter.concepts)}</div>
         ${chapter.lessons
           .map(
             (lesson, lessonIndex) =>
               `<h3>${index + 1}.${lessonIndex + 1} ${escape(lesson.title)}</h3><p>${escape(lesson.focus)}。</p>`,
           )
           .join('')}
         <h2>章节实践</h2><p>${escape(chapter.project)}。</p>
         <h2>学习记录</h2>
         <div class="bullet">我尝试的步骤</div><div class="write"></div>
         <div class="bullet">遇到的问题</div><div class="write"></div>
         <div class="bullet">验证结果与修改</div><div class="write"></div>`,
      ),
    ),
  ];
  return { html: documentHtml(title, course, sheets), title };
}

function labGuide(course) {
  const title = `${course.title} · 实验指导`;
  const sheets = [
    shell(
      title,
      course,
      1,
      `<p class="eyebrow">${escape(course.subject)} / 实践任务单</p>
       <h1>${escape(title)}</h1>
       <p class="lead">本册包含五个递进任务。开始前先读懂验收条件，完成最小可运行版本，再补充输入校验和体验改进。不要只比较输出是否相同，还要说明每一步为什么这样做。</p>
       <div class="box"><strong>先修要求</strong><br>${escape(course.prerequisites.join('；'))}。<br><br><strong>记录要求</strong>　保存输入样例、预期结果、实际结果和修改说明。</div>
       <h2>使用建议</h2>
       <div class="bullet">每个实验先独立尝试，再用测试记录检查结果。</div>
       <div class="bullet">一次只修改一个可能原因，保留修改前证据。</div>
       <div class="bullet">章节实践可以与学习手册配合使用，完整项目在阶段复盘中展示。</div>`,
    ),
    ...course.chapters.map((chapter, index) =>
      shell(
        title,
        course,
        index + 2,
        `<p class="eyebrow">实验 ${index + 1}</p>
         <h1>${escape(chapter.project)}</h1>
         <div class="box"><strong>关联概念</strong>　${escape(chapter.concepts)}</div>
         <h2>任务要求</h2>
         <p>结合“${escape(chapter.title)}”中的方法做出可运行版本。输入与过程要能够追溯，结果应满足任务描述，并能用至少三组数据检查。</p>
         <h2>建议步骤</h2>
         <div class="steps">
           ${[
             '用自己的话写出输入、处理、输出，标记还不确定的规则。',
             '先完成一个能运行的最小版本，用最小数据手动推演结果。',
             '加入正常、边界和异常输入，记录每一组预期与实际结果。',
             '修正首次偏离预期的位置，再重新运行全部样例。',
             '保存最终版本，说明一次修改及修改前后的差别。',
           ]
             .map((item) => `<div class="step">${escape(item)}</div>`)
             .join('')}
         </div>
         <h2>调试提示</h2>
         <p>每次只修改一个原因；记录修改前的证据。若结果偶尔正确，扩大样例范围并检查初始化、重复触发和边界条件。不要删除报错信息，先确认它指出的位置和类型。</p>
         <div class="box"><strong>完成检查</strong>
           <div class="check"><span>□ 正常输入可运行</span><span>□ 边界输入有预期结果</span><span>□ 已记录问题与修改</span></div>
           <div style="margin-top:3mm">我的测试记录：</div><div class="write"></div>
         </div>`,
      ),
    ),
  ];
  return { html: documentHtml(title, course, sheets), title };
}

function teacherGuide(course) {
  const title = `${course.title} · 教师备课与解答`;
  const sheets = [
    shell(
      title,
      course,
      1,
      `<p class="eyebrow">${escape(course.subject)} / 教师用书</p>
       <h1>${escape(title)}</h1>
       <p class="lead">本册面向授课教师，说明课程组织、常见误区、实践任务评价和拓展建议。评价应依据可观察的程序行为和说明，不以是否使用某一种固定积木或写法作为唯一标准。</p>
       <h2>课程定位</h2><p>${escape(course.summary)}</p>
       <h2>教学重点</h2>
       ${course.goals.map((item) => `<div class="bullet">${escape(item)}</div>`).join('')}
       <div class="box"><strong>课前检查</strong><br>确认环境能够保存离线工程，准备一份可运行的最小版本和一份含典型错误的版本。含错版本应只保留一个主要问题，便于学生先描述现象再提出验证方法。</div>`,
    ),
    ...course.chapters.map((chapter, index) =>
      shell(
        title,
        course,
        index + 2,
        `<p class="eyebrow">第 ${index + 1} 章教学建议</p>
         <h1>${escape(chapter.title)}</h1>
         <div class="box"><strong>概念线索</strong>　${escape(chapter.concepts)}</div>
         ${chapter.lessons
           .map(
             (lesson) =>
               `<h3>${escape(lesson.title)}</h3><p>${escape(lesson.focus)}。先让学生预测，再运行观察；提问时要求指出证据，并请另一名学生复述判断依据。</p>`,
           )
           .join('')}
         <h2>实践任务参考</h2><p><strong>${escape(chapter.project)}。</strong> 先建立最小正确版本，再对照输入、状态变化和输出逐项验证。可以接受不同实现，只要行为满足要求、边界得到处理且作者能解释关键选择。</p>
         <h2>常见误区与追问</h2>
         <p>误区一：看到最终结果正确就认为过程正确。追问：换一组输入后结果是否仍符合预期？误区二：一次改动多处来碰运气。追问：修改前后的证据分别是什么？</p>
         <h2>评价证据</h2>
         <div class="box">
           <strong>理解概念 25%</strong>　能用自己的话说明关键关系<br>
           <strong>实现与验证 35%</strong>　正常与边界输入通过并可复现<br>
           <strong>问题解决 25%</strong>　能定位问题、提出并验证假设<br>
           <strong>表达与改进 15%</strong>　能说明取舍和下一步改进
         </div>`,
      ),
    ),
  ];
  return { html: documentHtml(title, course, sheets), title };
}

async function main() {
  const executablePath =
    process.env.CHROME_PATH ||
    [
      'C:/Program Files/Google/Chrome/Application/chrome.exe',
      'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
      '/usr/bin/google-chrome',
      '/usr/bin/chromium',
    ].find((candidate) => existsSync(candidate));
  const browser = await chromium.launch({
    executablePath,
    headless: true,
    args: [
      '--allow-file-access-from-files',
      '--font-render-hinting=none',
      '--no-sandbox',
    ],
  });
  const temporaryDirectory = mkdtempSync(path.join(os.tmpdir(), 'stem86-pdf-'));
  try {
    const page = await browser.newPage();
    let count = 0;
    for (const course of catalog.courses) {
      for (const [role, build] of [
        ['handbook', handbook],
        ['lab-guide', labGuide],
        ['teacher-guide', teacherGuide],
      ]) {
        const { html, title } = build(course);
        const target = path.join(outputDirectory, `${course.key}-${role}.pdf`);
        const temporaryHtml = path.join(
          temporaryDirectory,
          `${course.key}-${role}.html`,
        );
        writeFileSync(temporaryHtml, html, 'utf8');
        await page.goto(pathToFileURL(temporaryHtml).href, {
          waitUntil: 'load',
        });
        await page.evaluate(() => document.fonts.ready);
        await page.pdf({
          path: target,
          format: 'A4',
          margin: { bottom: '0', left: '0', right: '0', top: '0' },
          preferCSSPageSize: true,
          printBackground: true,
          tagged: true,
        });
        if (statSync(target).size < 20_000) {
          throw new Error(`Rendered PDF is unexpectedly small: ${title}`);
        }
        count += 1;
      }
    }
    console.log(`Rendered ${count} searchable A4 PDFs with Chromium.`);
  } finally {
    await browser.close();
    rmSync(temporaryDirectory, { force: true, recursive: true });
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
