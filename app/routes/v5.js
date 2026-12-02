// Change the version here when copying this route file and its views.
const version = 'v5'
const v = '/' + version + '/'
const vGet = version + '/'

const adjudicationsProductId = 'adjudications'
const adjudicationsHelpData = '../views/' + vGet + adjudicationsProductId + '/help'
const adjudicationsNavigation = require(adjudicationsHelpData + '/navigation.json')
const adjudicationsTopics = {
  overview: require(adjudicationsHelpData + '/topics/overview.json'),
  'roles-and-access': require(adjudicationsHelpData + '/topics/roles-and-access.json'),
  'creating-a-report': require(adjudicationsHelpData + '/topics/creating-a-report.json'),
  'contact-us': require(adjudicationsHelpData + '/topics/contact-us.json')
}

const officialVisitsProductId = 'official-visits'
const officialVisitsHelpData = '../views/' + vGet + officialVisitsProductId + '/help'

function registerProductGuide(router, { productId, title, navigation, topics }) {
  const helpUrl = v + productId + '/help'
  const guideView = vGet + 'product-guide'
  const topicUrls = Object.fromEntries(Object.keys(topics).map(id => [
    id, id === 'overview' ? helpUrl : helpUrl + '/' + id
  ]))

  for (const [id, topicContent] of Object.entries(topics)) {
    const guide = {
      guideTitle: title,
      navigationGroups: navigation.groups,
      activeTopic: id,
      topicContent,
      topicUrls
    }
    if (!topicContent.walkthrough) {
      router.get(topicUrls[id], (req, res) => res.render(guideView + '/index', guide))
      continue
    }

    const sections = topicContent.walkthrough.map((section, index) => ({
      ...section,
      href: section.rows ? topicUrls[id] + (index === 0 ? '' : '/' + (index + 1)) : undefined
    }))
    for (const [sectionIndex, section] of sections.entries()) {
      if (section.href) {
        router.get(section.href, (req, res) => res.render(guideView + '/walkthrough', {
          ...guide, sections, sectionIndex
        }))
      }
    }
  }

  return helpUrl
}

module.exports = router => {
  const urls = {
    home: v + 'dps-home',
    adjudications: v + adjudicationsProductId,
    officialVisits: v + officialVisitsProductId,
    adjudicationsHelp: registerProductGuide(router, {
      productId: adjudicationsProductId,
      title: 'Help using Adjudications',
      navigation: adjudicationsNavigation,
      topics: adjudicationsTopics
    }),
    officialVisitsHelp: registerProductGuide(router, {
      productId: officialVisitsProductId,
      title: 'Help using Official Visits',
      navigation: require(officialVisitsHelpData + '/navigation.json'),
      topics: {
        overview: require(officialVisitsHelpData + '/topics/overview.json'),
        'roles-and-access': require(officialVisitsHelpData + '/topics/roles-and-access.json'),
        'booking-an-official-visit': require(officialVisitsHelpData + '/topics/booking-an-official-visit.json'),
        'contact-us': require(officialVisitsHelpData + '/topics/contact-us.json')
      }
    })
  }

  router.get(urls.home, (req, res) => res.render(vGet + 'dps-home', { urls }))
  router.get(urls.adjudications, (req, res) => res.render(vGet + adjudicationsProductId + '/index', { urls }))
  router.get(urls.officialVisits, (req, res) => res.render(vGet + officialVisitsProductId + '/index', { urls }))
}
