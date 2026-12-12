import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

/** 상태 — 사용 중 · 보류(다시 열 수 있다) · 완료(한 번 쓰고 목적을 다했다) · 종료(운영을 닫았다)
 *  2026-09-13 멈춤·끝남·폐기에서 바꿨다. «폐기» 는 버린 물건으로 읽혔다(docs/explore/status-badge.html) */
export const STATUS = ['사용 중', '보류', '완료', '종료'] as const;
/** 갈래 — 무엇을 위해 만들었나 */
export const PURPOSE = ['생활', '돈', '일·커리어', '개발 도구', '공부·관심사'] as const;

const projects = defineCollection({
  loader: glob({ pattern: '**/*.{md,mdx}', base: './src/content/projects' }),
  schema: z.object({
    /** 목록과 글머리에 그대로 뜨는 이름 */
    title: z.string(),
    /** 한 줄 — 무엇인지 */
    tagline: z.string(),
    /** 2026.08 처럼. 목록 정렬 기준 */
    period: z.string(),
    /** 지금 어떤가. 목록 카드와 글머리에 배지로 선다 */
    status: z.enum(STATUS).default('사용 중'),
    /** 무엇을 위해 만들었나. 목록 위 칩으로 거른다 */
    purpose: z.enum(PURPOSE),
    /** 보류하거나 종료한 까닭 한 줄 — 카드에 선다 */
    ended: z.string().optional(),
    tags: z.array(z.string()).default([]),
    github: z.string().url().optional(),
    /** 열어볼 것 하나 — 사이트 안 경로도 된다 */
    link: z.string().optional(),
    linkLabel: z.string().optional(),
    /** 아직 안 여는 것. 목록에 이름만 남고 페이지는 안 만든다 */
    draft: z.boolean().default(false),
    /** 소개를 public/<슬러그>/index.html 로 직접 지은 편. 틀에 맞춘 페이지를 만들지 않는다 */
    own: z.boolean().default(false),
    /** 이게 무엇인가 — «안드로이드 앱» · «대시보드» 처럼. 카드와 기둥 맨 위에 선다 */
    kind: z.string().optional(),
    /** 카드에 서는 앱 아이콘 (정사각 png) */
    icon: z.string().optional(),
    /** 어느 자리에서 도는가. 카드 제목 옆에 로고로 선다 */
    platform: z.array(z.enum(['android', 'apple', 'terminal'])).default([]),
    /** 홈 카드에 나란히 세우는 앱 화면. 없으면 아이콘이 대신 선다.
        이름이 shot- 으로 시작하는 것은 시안 비교판이라 여기 넣지 않는다 */
    screens: z.array(z.object({
      src: z.string(),
      label: z.string().default(''),
    })).default([]),
    /** 글머리에 세우는 그림 · 낮에 쓸 판 */
    cover: z.string().optional(),
    coverLight: z.string().optional(),
    /** 글머리에 그림을 자동으로 세울지. 본문에서 직접 놓으면 끈다 */
    headCover: z.boolean().default(true),
    /** 이럴 때 쓴다 — 서너 줄 */
    use: z.array(z.string()).default([]),
    /** 맨 위 한 자리 — 기간과 상관없이 「지금 쓰는 것」 맨 앞에 선다.
        크기는 그대로다. 하나만 둘 수 있고 둘이면 빌드가 선다*/
    pin: z.boolean().default(false),
    /** 같이 쓰는 편 — 슬러그로. 홈 카드 아래에 «↳ 이름과 함께» 한 줄로 선다.
        한쪽에만 적어도 양쪽 카드에 서니 두 편에 겹쳐 적지 않는다 */
    with: z.array(z.string()).default([]),
    /** 그전 모습 */
    shots: z.array(z.object({
      src: z.string(),
      label: z.string().default(''),
      note: z.string().default(''),
    })).default([]),
  }),
});

/**
 * 개발기 — 같은 슬러그로 짝을 이룬다. 소개(`/슬러그`)는 «무엇을 하는 앱인가»,
 * 개발기(`/슬러그/making`)는 «어떻게 만들었나». 읽는 사람이 달라서 화면을 나눴다.
 */
const making = defineCollection({
  loader: glob({ pattern: '**/*.{md,mdx}', base: './src/content/making' }),
  schema: z.object({
    /** 개발기 화면의 한 줄 */
    tagline: z.string(),
  }),
});

/** 왜 만들었나 — 시작 전. 쓰던 것 · 막힌 지점 · 전 → 후 */
const why = defineCollection({
  loader: glob({ pattern: '**/*.{md,mdx}', base: './src/content/why' }),
  schema: z.object({ tagline: z.string() }),
});

/** 노트 — writing.sungd.uk 기술 글. 표지 없이 날짜·제목만 목록에 선다 */
const notes = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/notes' }),
  schema: z.object({
    title: z.string(),
    pubDate: z.coerce.date(),
    tags: z.array(z.string()).default([]),
  }),
});

export const collections = { projects, why, making, notes };
