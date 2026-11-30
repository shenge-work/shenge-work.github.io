/**
 * /company.html 独立档案页（M2）—— 复刻 company.html 内联路由脚本：
 *   ?c=id → 单公司档案；无 / 未知 id → 全部档案列表。
 * ?c= 切换保持整页导航（与旧版 <a href="?c=…"> 行为一致，URL 态不变）。
 * SSG 直出列表态（SEO 可见全部档案入口）；带 ?c= 访问时水合后即刻切换（首帧时序与
 * 旧版「内联脚本同步渲染」同为绘制前完成）。
 */
import { useEffect, useState } from 'react';
import CompanyProfilePanel from './CompanyProfilePanel';
import { COMPANY_META, getCompany, listCompanies, type Company } from './data';

export default function CompanyPage() {
  const [visit, setVisit] = useState<{ id: string; c: Company | null }>({ id: '', c: null });

  useEffect(() => {
    const q = new URLSearchParams(location.search).get('c') || '';
    setVisit({ id: q, c: q ? getCompany(q) : null });
    /* 移除深链首帧骨架标记（列表态 / 未知 id 也要移除，否则列表会被 CSS 藏住） */
    document.documentElement.classList.remove('cp-route-detail');
  }, []);

  if (visit.c) {
    return (
      <>
        <CompanyProfilePanel c={visit.c} />
        {COMPANY_META.disclaimer ? (
          <p className="cp-disclaimer" style={{ marginTop: '14px' }}>{COMPANY_META.disclaimer}</p>
        ) : null}
      </>
    );
  }

  return <CompanyList unknownId={visit.id} />;
}

/* 与 resume.html / index.astro 工作经历卡上的 data-cp 一致：这 4 家是本人任职公司，
   其余 6 家是同赛道友商 / 行业参照档案。列表原样平铺 10 张卡时读者分不清两者。 */
const WORK_PROFILE_IDS = new Set(['comein', 'zhishu', 'fanggeek', 'chowsang']);

function CompanyGroup({
  title, note, items, kind,
}: { title: string; note: string; items: Company[]; kind: 'work' | 'peer' }) {
  if (!items.length) return null;
  return (
    <section className="cpn-group">
      <p className="cpn-group-head">{title}<span className="cpn-group-note">{note}</span></p>
      <div className="cp-list cpn-list">
        {items.map((x) => (
          <a key={x.id} className="cp-list-card" href={'?c=' + encodeURIComponent(x.id || '')}>
            <span className="cp-list-name">
              <span className={'cpn-tag' + (kind === 'work' ? ' is-work' : '')}>
                {kind === 'work' ? '任职' : '对比'}
              </span>
              {x.name}
            </span>
            <span className="cp-list-ind">{x.industry || ''}</span>
            <span className="cp-list-oneline">{x.oneLine || ''}</span>
            <span className="cp-list-go">查看档案 →</span>
          </a>
        ))}
      </div>
    </section>
  );
}

function CompanyList({ unknownId }: { unknownId: string }) {
  const all = listCompanies();
  const work = all.filter((x) => WORK_PROFILE_IDS.has(x.id));
  const peers = all.filter((x) => !WORK_PROFILE_IDS.has(x.id));
  return (
    <>
      <p className="cp-list-note">
        {unknownId
          ? `没有找到「${unknownId}」的档案，以下是全部档案：`
          : '选择一家公司查看完整档案：'}
      </p>
      <CompanyGroup title="任职公司" note="我实际工作过的 4 家" items={work} kind="work" />
      <CompanyGroup title="对比公司" note="同赛道友商 / 行业参照" items={peers} kind="peer" />
    </>
  );
}
