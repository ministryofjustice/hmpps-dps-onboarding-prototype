// Change the version here when copying this route file and its views.
const version = 'v5'
const v = '/' + version + '/'
const vGet = version + '/'

const adjudicationsNavigation = require('../views/' + vGet + 'adjudications/help/navigation.json')

const adjudications = v + 'adjudications'
const urls = {
  home: v + 'dps-home',
  adjudications,
  adjudicationsHelp: adjudications + '/help'
}

module.exports = router => {
  router.get(urls.home, (req, res) => res.render(vGet + 'dps-home', { urls }))
  router.get(urls.adjudications, (req, res) => res.render(vGet + 'adjudications/index', { urls }))
  router.get(urls.adjudicationsHelp, (req, res) => res.render(vGet + 'adjudications/help/index', {
    navigationGroups: adjudicationsNavigation.groups,
    activeTopic: 'overview'
  }))
}
