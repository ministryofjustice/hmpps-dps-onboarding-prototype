// Change the version here when copying this route file and its views.
const version = 'v5'

const { readFile } = require('node:fs/promises')
const path = require('node:path')
const MarkdownIt = require('markdown-it')
const { imageSizeFromFile } = require('image-size/fromFile')

const markdown = new MarkdownIt({ html: false })
const classes = {
  paragraph_open: 'govuk-body',
  bullet_list_open: 'govuk-list govuk-list--bullet',
  ordered_list_open: 'govuk-list govuk-list--number',
  hr: 'govuk-section-break govuk-section-break--m govuk-section-break--visible'
}

module.exports = router => {
  const base = '/' + version
  const urls = {
    home: base + '/dps-home',
    adjudications: base + '/adjudications',
    officialVisits: base + '/official-visits',
    adjudicationsHelp: registerProductGuide(router, 'adjudications'),
    officialVisitsHelp: registerProductGuide(router, 'official-visits')
  }

  router.get(urls.home, (req, res) => res.render(version + '/dps-home', { urls }))
  router.get(urls.adjudications, (req, res) => res.render(version + '/adjudications/index', { urls }))
  router.get(urls.officialVisits, (req, res) => res.render(version + '/official-visits/index', { urls }))
}

function registerProductGuide(router, productId) {
  const helpUrl = '/' + version + '/' + productId + '/help'
  const appDir = path.resolve(__dirname, '..')
  const helpDir = path.join(appDir, 'views', version, productId, 'help')

  // Read at request time so authors can preview content and navigation edits on refresh.
  router.get([helpUrl, helpUrl + '/:topic', helpUrl + '/:topic/:section'], async (req, res, next) => {
    try {
      const navigation = JSON.parse(await readFile(path.join(helpDir, 'navigation.json'), 'utf8'))
      const { pages, fileUrls, topicUrls } = indexGuide(navigation, helpUrl)
      const page = pages.get(req.path.replace(/\/$/, ''))
      if (!page) return next()

      const { entries, topic, index } = page
      const walkthrough = Boolean(topic.sections)
      const documents = await Promise.all(entries.map(entry =>
        readPage(path.join(helpDir, 'topics', entry.file), walkthrough ? 'h2' : 'h1')
      ))
      const document = documents[index]
      const file = entries[index].file
      const assetPath = helpUrl + '/' + topic.id
      const body = await renderBody(document.tokens, {
        file,
        fileUrls,
        assetDir: path.join(appDir, 'assets/images', assetPath),
        assetUrl: '/public/images' + assetPath,
        illustrated: topic.layout === 'illustrated',
        newTabLinks: topic.newTabLinks || []
      })

      const view = walkthrough ? 'walkthrough' : 'index'
      res.render(version + '/product-guide/' + view, {
        guideTitle: navigation.title,
        title: walkthrough ? topic.title : document.title,
        activeTopic: topic.id,
        navigationGroups: navigation.groups,
        topicUrls,
        body,
        sections: entries.map((entry, i) => ({ href: entry.href, title: documents[i].title })),
        sectionIndex: index,
        button: topic.buttons?.[path.basename(file)]
      })
    } catch (error) {
      next(new Error('Help using ' + productId + ': ' + error.message, { cause: error }))
    }
  })
  return helpUrl
}

function indexGuide(navigation, helpUrl) {
  const pages = new Map()
  const fileUrls = new Map()
  const topicUrls = Object.create(null)
  const ids = new Set()
  const start = navigation.start || 'overview'

  for (const group of navigation.groups) {
    for (const { topics = [] } of [group, ...(group.subgroups || [])]) {
      for (const topic of topics) {
        const { id, file, sections } = topic
        if (typeof id !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id) || ids.has(id)) {
          throw new Error('Invalid or duplicate topic ID: ' + id)
        }
        ids.add(id)
        if (!file && !sections) continue // A planned topic in the sidebar.
        if (sections && (file || !Array.isArray(sections) || !sections.length)) {
          throw new Error('Specify one article file or a list of sections for ' + id)
        }

        const base = id === start ? helpUrl : helpUrl + '/' + id
        topicUrls[id] = base
        const files = file ? [file] : sections.map(name => id + '/' + name)
        const entries = files.map((name, index) => {
          const href = index === 0 ? base : base + '/' + (index + 1)
          if (!name.endsWith('.md') || name.includes('\\') || name.split('/').some(part => !part || part === '.' || part === '..')) {
            throw new Error('Invalid Markdown filename: ' + name)
          }
          if (pages.has(href) || fileUrls.has(name)) {
            throw new Error('Duplicate page URL or filename: ' + href + ' (' + name + ')')
          }
          fileUrls.set(name, href)
          return { file: name, href }
        })
        entries.forEach((entry, index) => pages.set(entry.href, { topic, entries, index }))
      }
    }
  }
  if (!pages.has(helpUrl)) throw new Error('Missing guide start page: ' + start)
  return { pages, fileUrls, topicUrls }
}

async function readPage(filename, titleTag) {
  const tokens = markdown.parse(await readFile(filename, 'utf8'), {})
  if (tokens[0]?.type !== 'heading_open' || tokens[0].tag !== titleTag) {
    throw new Error(filename + ' must begin with ' + (titleTag === 'h1' ? '# ' : '## ') + 'and a title')
  }
  const title = tokens[1].children.map(token => token.content).join('')
  const body = tokens.slice(3)
  if (!title.trim() || body.some(t => t.type === 'heading_open' && t.tag === 'h1')) {
    throw new Error('Check the page title and subheadings in ' + filename)
  }
  return { title, tokens: body }
}

function prepareLink(token, context) {
  const href = token.attrGet('href')
  const [target] = href.split(/[?#]/, 1)
  if (target.endsWith('.md') && !/^(?:[a-z]+:|\/)/i.test(target)) {
    const file = path.posix.join(path.posix.dirname(context.file), decodeURIComponent(target))
    const url = context.fileUrls.get(file)
    if (!url) throw new Error(context.file + ' links to an unpublished page: ' + target)
    token.attrSet('href', url + href.slice(target.length))
  }
  token.attrSet('class', 'govuk-link govuk-link--no-visited-state')
  if (context.newTabLinks.includes(href)) {
    token.attrSet('target', '_blank')
    token.attrSet('rel', 'noopener')
  }
}

async function prepareImage(token, context) {
  const name = decodeURIComponent(token.attrGet('src')).replace(/^\.\//, '')
  if (name.includes('\\') || name.split('/').some(part => !part || part === '.' || part === '..')) {
    throw new Error('Use a screenshot filename relative to the topic’s image folder in ' + context.file)
  }
  const { width, height } = await imageSizeFromFile(path.join(context.assetDir, name))
  token.attrSet('src', context.assetUrl + '/' + name.split('/').map(encodeURIComponent).join('/'))
  token.attrSet('width', width)
  token.attrSet('height', height)
  token.attrSet('loading', 'lazy')
}

// Only pair a step when it ends in a single standalone image. Every other
// arrangement renders in the exact order the author wrote it.
function renderIllustrated(tokens, render) {
  const groups = []
  let group = []
  for (const token of tokens) {
    const heading = token.type === 'heading_open' && ['h2', 'h3'].includes(token.tag)
    if (token.level === 0 && (heading || token.type === 'hr')) {
      if (group.length) groups.push(group)
      group = []
    }
    group.push(token)
  }
  groups.push(group)

  return groups.map(step => {
    const [paragraph, inline] = step.slice(-3)
    const images = step.flatMap(token => token.children || []).filter(child => child.type === 'image')
    const endsInImage = paragraph?.type === 'paragraph_open' && paragraph.level === 0 &&
      inline?.children?.length === 1 && inline.children[0].type === 'image'
    if (step[0]?.tag !== 'h3' || images.length !== 1 || !endsInImage) return render(step)

    return '<section class="dps-guide-example"><div>' + render(step.slice(0, -3)) +
      '</div>' + render([inline]) + '</section>'
  }).join('\n')
}

async function renderBody(tokens, context) {
  const images = []
  for (const token of tokens) {
    if (classes[token.type]) token.attrSet('class', classes[token.type])
    if (token.type === 'heading_open') {
      const medium = token.tag === 'h2' || (context.illustrated && token.tag === 'h3')
      token.attrSet('class', medium ? 'govuk-heading-m' : 'govuk-heading-s')
    }
    for (const child of token.children || []) {
      if (child.type === 'link_open') prepareLink(child, context)
      if (child.type === 'image') images.push(child)
    }
  }
  await Promise.all(images.map(image => prepareImage(image, context)))
  const render = part => markdown.renderer.render(part, markdown.options, {})
  return context.illustrated ? renderIllustrated(tokens, render) : render(tokens)
}
