# 1-counter-app

Topic 16 lab: a Flask app that counts page hits in Redis, run with Docker Compose.

```
docker compose up --detach
curl http://localhost:5001
docker compose exec redis redis-cli get hits
docker compose down            # add --volumes --rmi all to also remove data and images
```
