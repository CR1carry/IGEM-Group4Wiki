/*
 * iGEM Wiki 站点结构配置
 * ------------------------------------------------------------
 * Desktop 上的每一颗星球 = 下面的一个节点对象。
 *
 * 中心 Desktop 直接连着的五颗是「行星」：点一下，镜头推近聚焦到它。
 * 行星的 children 是它的「小星球」：聚焦后一颗一颗伸出来，点一下跳到行星页面里对应的小标题。
 * 小星球在最初的全景界面里不显示。
 *
 * 新增小星球：把它写进行星的 children 数组，并在行星页面里加一个同名的小标题（id 见 href 里的 # 后面）。
 *
 * 字段说明
 *   id       必填，全站唯一；只用小写字母、数字和连字符
 *   label    必填，星球旁边显示的名字
 *   href     选填，点击后跳转的页面（相对站点根目录）；不写时默认 pages/<id>.html
 *   color    选填，星球颜色；不写时继承父节点
 *   children 选填，小星球数组
 */
window.WIKI_DATA = {
  year: '2026',
  team: 'Group Interview Group 4',

  root: {
    id: 'desktop',
    label: 'Desktop',
    children: [
      { id: 'home', label: 'Home', color: '#ff8f66', href: 'pages/home.html', children: [
        { id: 'home-project-background', label: 'Project Background', href: 'pages/home.html#project-background' },
        { id: 'home-design', label: 'Design', href: 'pages/home.html#design' },
        { id: 'home-engineering', label: 'Engineering', href: 'pages/home.html#engineering' },
        { id: 'home-safety', label: 'Safety and Security', href: 'pages/home.html#safety-and-security' },
        { id: 'home-future-work', label: 'Future Work', href: 'pages/home.html#future-work' }
      ] },
      { id: 'wet-lab', label: 'Wet Lab', color: '#5fd4c4', href: 'pages/wet-lab.html', children: [
        { id: 'wet-lab-experiment', label: 'Experiment', href: 'pages/wet-lab.html#experiment' },
        { id: 'wet-lab-results', label: 'Results', href: 'pages/wet-lab.html#results' }
      ] },
      { id: 'dry-lab', label: 'Dry Lab', color: '#7aa2ff', href: 'pages/dry-lab.html', children: [
        { id: 'dry-lab-model', label: 'Model', href: 'pages/dry-lab.html#model' },
        { id: 'dry-lab-software', label: 'Software', href: 'pages/dry-lab.html#software' }
      ] },
      { id: 'human-practice', label: 'Human Practice', color: '#f2c14e', href: 'pages/human-practice.html', children: [
        { id: 'human-practice-introduction', label: 'Introduction', href: 'pages/human-practice.html#introduction' },
        { id: 'human-practice-sustainability', label: 'Sustainability', href: 'pages/human-practice.html#sustainability' }
      ] },
      { id: 'team', label: 'Team', color: '#c79bf2', href: 'pages/team.html', children: [] }
    ]
  }
};
