/**
 * Step-by-Step Click-to-Reveal Helpers + Native PowerPoint OOXML Entrance Animation Injector.
 *
 * Any slide element whose `id` starts with `qisi-reveal-` (or contains explicit
 * `【答案` / `参考答案` / `规范解析` markers) is treated as a step-by-step reveal item:
 *  - In Fullscreen Classroom Mode, it is veiled until the teacher clicks / presses Space.
 *  - In exported `.pptx`, we post-process the generated ZIP's `ppt/slides/slideN.xml`
 *    to inject standards-compliant OOXML `<p:timing>` click-to-appear entrance animations
 *    for those shape IDs (`spid`), compatible with PowerPoint, WPS Office, and Keynote!
 */

import JSZip from 'jszip';
import type { PPTElement, Slide } from '@openmaic/dsl';

export interface RevealItem {
  readonly elementId: string;
  readonly stepOrder: number;
  readonly label: string;
  readonly element: PPTElement;
}

function stripHtml(html: string): string {
  return html.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
}

export function extractSlideRevealItems(slide: Slide): RevealItem[] {
  const items: RevealItem[] = [];
  for (const el of slide.elements) {
    const id = el.id || '';
    const explicitMatch = /^qisi-reveal-(\d+)/i.exec(id);
    if (explicitMatch) {
      const stepOrder = Number(explicitMatch[1]) || items.length + 1;
      const text = el.type === 'text' ? stripHtml(el.content || '') : '';
      items.push({
        elementId: id,
        stepOrder,
        label: text.slice(0, 14) || `第 ${stepOrder} 步解析`,
        element: el,
      });
      continue;
    }
    if (el.type === 'text') {
      const plain = stripHtml(el.content || '');
      if (/^(?:✅\s*)?(?:【?(?:参考答案|标准答案|规范解答|规范解析|答案解析)】?|🎯\s*参考答案)/.test(plain)) {
        items.push({
          elementId: id,
          stepOrder: 100 + items.length,
          label: plain.slice(0, 14) || '参考答案',
          element: el,
        });
      }
    }
  }
  return items.sort((a, b) => a.stepOrder - b.stepOrder);
}

function buildClickAppearTimingXml(spids: number[]): string {
  if (spids.length === 0) return '';
  let nodeId = 3;
  const parBlocks = spids.map((spid) => {
    const outerId = nodeId++;
    const innerId = nodeId++;
    const effectParId = nodeId++;
    const setId = nodeId++;
    const fadeId = nodeId++;
    return `
      <p:par>
        <p:cTn id="${outerId}" fill="hold">
          <p:stCondLst><p:cond delay="indefinite"/></p:stCondLst>
          <p:childTnLst>
            <p:par>
              <p:cTn id="${innerId}" fill="hold">
                <p:stCondLst><p:cond delay="0"/></p:stCondLst>
                <p:childTnLst>
                  <p:par>
                    <p:cTn id="${effectParId}" presetID="10" presetClass="entr" presetSubtype="0" fill="hold" grpId="0" nodeType="clickEffect">
                      <p:stCondLst><p:cond delay="0"/></p:stCondLst>
                      <p:childTnLst>
                        <p:set>
                          <p:cBhvr>
                            <p:cTn id="${setId}" dur="1" fill="hold">
                              <p:stCondLst><p:cond delay="0"/></p:stCondLst>
                            </p:cTn>
                            <p:tgtEl><p:spTgt spid="${spid}"/></p:tgtEl>
                            <p:attrNameLst><p:attrName>style.visibility</p:attrName></p:attrNameLst>
                          </p:cBhvr>
                          <p:to><p:strVal val="visible"/></p:to>
                        </p:set>
                        <p:animEffect transition="in" filter="fade">
                          <p:cBhvr>
                            <p:cTn id="${fadeId}" dur="350"/>
                            <p:tgtEl><p:spTgt spid="${spid}"/></p:tgtEl>
                          </p:cBhvr>
                        </p:animEffect>
                      </p:childTnLst>
                    </p:cTn>
                  </p:par>
                </p:childTnLst>
              </p:cTn>
            </p:par>
          </p:childTnLst>
        </p:cTn>
      </p:par>`;
  });

  const buildList = spids
    .map((spid) => `<p:bldP spid="${spid}" grpId="0" uiExpand="1"/>`)
    .join('');

  return `<p:timing>
  <p:tnLst>
    <p:par>
      <p:cTn id="1" dur="indefinite" restart="never" nodeType="tmRoot">
        <p:childTnLst>
          <p:seq concurrent="1" nextAc="seek">
            <p:cTn id="2" dur="indefinite" nodeType="mainSeq">
              <p:childTnLst>${parBlocks.join('')}
              </p:childTnLst>
            </p:cTn>
            <p:prevCondLst><p:cond evt="onPrev" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:prevCondLst>
            <p:nextCondLst><p:cond evt="onNext" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:nextCondLst>
          </p:seq>
        </p:childTnLst>
      </p:cTn>
    </p:par>
  </p:tnLst>
  <p:bldLst>${buildList}</p:bldLst>
</p:timing>`;
}

/**
 * Post-process a generated PPTX Blob to inject native PowerPoint click-to-reveal
 * entrance animations for any slide containing `qisi-reveal-*` or answer elements.
 */
export async function injectPptxRevealAnimations(
  pptxBlob: Blob,
  slidesInDeckOrder: readonly (Slide | null)[],
): Promise<Blob> {
  const slideReveals = slidesInDeckOrder.map((slide) =>
    slide ? extractSlideRevealItems(slide) : [],
  );
  if (slideReveals.every((list) => list.length === 0)) {
    return pptxBlob;
  }

  try {
    const zip = await JSZip.loadAsync(await pptxBlob.arrayBuffer());
    let mutated = false;

    for (let i = 0; i < slideReveals.length; i += 1) {
      const items = slideReveals[i];
      if (items.length === 0) continue;
      const slidePath = `ppt/slides/slide${i + 1}.xml`;
      const file = zip.file(slidePath);
      if (!file) continue;
      const xml = await file.async('string');
      if (xml.includes('<p:timing>')) continue;

      // Match <p:sp> blocks whose text content matches each reveal item's prefix
      const spRegex = /<p:sp\b[\s\S]*?<\/p:sp>/g;
      const shapes: { spid: number; text: string }[] = [];
      let m: RegExpExecArray | null;
      while ((m = spRegex.exec(xml)) !== null) {
        const block = m[0];
        const idMatch = /<p:cNvPr\b[^>]*\bid="(\d+)"/.exec(block);
        if (!idMatch) continue;
        const texts = Array.from(block.matchAll(/<a:t>([\s\S]*?)<\/a:t>/g))
          .map((t) => t[1])
          .join('');
        shapes.push({ spid: Number(idMatch[1]), text: texts });
      }

      const targetSpids: number[] = [];
      for (const item of items) {
        const needle = item.label.slice(0, 8).trim();
        const found = shapes.find(
          (sh) =>
            !targetSpids.includes(sh.spid) &&
            ((needle && sh.text.includes(needle)) ||
              sh.text.includes('规范解析') ||
              sh.text.includes('参考答案')),
        );
        if (found) targetSpids.push(found.spid);
      }

      if (targetSpids.length > 0 && xml.includes('</p:sld>')) {
        const timingXml = buildClickAppearTimingXml(targetSpids);
        const updated = xml.replace('</p:sld>', `${timingXml}</p:sld>`);
        zip.file(slidePath, updated);
        mutated = true;
      }
    }

    if (!mutated) return pptxBlob;
    return await zip.generateAsync({ type: 'blob' });
  } catch {
    return pptxBlob;
  }
}
