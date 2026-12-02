import HomeBarbers from './HomeBarbers.jsx'
import HomeClosing from './HomeClosing.jsx'
import HomeHero from './HomeHero.jsx'
import HomePrices from './HomePrices.jsx'
import HomeReviews from './HomeReviews.jsx'
import HomeWork from './HomeWork.jsx'

export default function Home() {
  return (
    <>
      <HomeHero />
      <HomePrices />
      <HomeWork />
      <HomeBarbers />
      <HomeReviews />
      <HomeClosing />
    </>
  )
}
