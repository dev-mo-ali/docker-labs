1. Start the nodes
docker compose up -d


2. Initialize Docker Swarm
docker exec manager docker swarm init --advertise-addr eth0


3. Join workers automatically
Using PowerShell:
$token = docker exec manager docker swarm join-token -q worker

docker exec worker1 docker swarm join --token $token manager:2377

docker exec worker2 docker swarm join --token $token manager:2377


4. Verify the cluster
docker exec manager docker node ls


5. Deploy Nginx
docker exec manager docker service create --name web --replicas 3 --publish 8080:80 nginx:alpine


docker exec manager docker service ps web


Access: http://localhost:8080
6. Simulate node failure
docker compose stop worker1


Recover the node:
docker compose start worker1


7. Clean up
Remove containers while retaining Docker Engine data:
docker compose down


Remove everything, including stored Swarm state and images:
docker compose down -v


Note: This configuration is intended for a local training lab, uses privileged containers, and has not been runtime-tested on your Docker Desktop installation.