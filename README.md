# Horizon

Equity valuation and probabilistic forecasting for US-listed stocks. Enter a ticker to see how the company is performing, what it may be worth today, where its share price could be in two years, and the risks around that forecast.

No database; nothing is saved. Each analysis is one live retrieval from Financial Modeling Prep (FMP). One fixed login (user id and password in the server's `.env`) protects the whole site. **Try a demo** loads an invented company without calling the provider.

How every number is calculated: see [METHODOLOGY.md](METHODOLOGY.md).

| Tab | Question it answers |
|---|---|
| Fundamentals | How is the company performing? Key figures, five-year price chart, quarterly revenue and EPS, detailed financials. |
| Valuation | What is it reasonably worth today? Forward DCF intrinsic value, football field of core methods, market expectations (reverse DCF, analyst targets), composite and additional methods. |
| Forecast | Where could the price be in two years? Median of 20,000 simulated earnings × P/E outcomes, bear / base / bull, distribution, scenario analysis, editable assumptions. |
| Risk | How bumpy could the path be? 5,000 historical-volatility price paths: loss probabilities, drawdown, 24-month fan chart. |

## Run it

### Production (the VPS, HTTPS)

Served at **https://horizon.srv898019.hstgr.cloud** behind the same Traefik proxy as OptionJournal. The `horizon` service lives in OptionJournal's `infra/docker-compose.yml`. Create `/root/horizon` and its `.env` before pulling that compose file, or every `docker compose` command in `/root` fails.

```bash
# first time
git clone https://github.com/thomaspt74/horizon /root/horizon
cd /root/horizon && cp .env.example .env     # set FMP_API_KEY, APP_USER, APP_PASSWORD
# every deploy
cd /root/horizon && git pull origin main
cd /root && docker compose up -d --build horizon
docker logs horizon --tail 50
```

### Local

```bash
cp .env.example .env
docker compose --env-file .env up -d --build     # http://localhost:3200, this machine only
```

Or without Docker: `npm install`, `npm run dev`, `npm test`, `npm run typecheck`.

| Setting | Needed | Meaning |
|---|---|---|
| `FMP_API_KEY` | yes | Financial Modeling Prep key. Stays on the server. |
| `APP_USER`, `APP_PASSWORD` | yes | The one login. In production the site stays closed (503) until both are set. Ten wrong attempts from one address lock it out for 15 minutes. |
| `HOST_PORT` | no | Local port (default 3200). |

For educational and research purposes. Model estimates are not investment recommendations.
