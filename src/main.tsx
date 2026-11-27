import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './index.css'
import cardsBgImg from './assets/cardsBG.png'
import card1Img from './assets/card1.png'
import card2Img from './assets/card2.png'

const rootStyle = document.documentElement.style
rootStyle.setProperty('--cards-bg-url', `url("${cardsBgImg}")`)
rootStyle.setProperty('--card1-bg-url', `url("${card1Img}")`)
rootStyle.setProperty('--card2-bg-url', `url("${card2Img}")`)

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
