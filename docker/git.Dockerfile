FROM alpine:3.18

RUN apk add --no-cache git openssh-server

# Create git user
RUN adduser -D -s /usr/bin/git-shell git
RUN echo "git:git" | chpasswd

# Setup SSH
RUN mkdir /var/run/sshd
RUN ssh-keygen -A

# Create repositories directory
RUN mkdir -p /var/lib/git && chown -R git:git /var/lib/git

# Configure git-shell to allow git commands
RUN git init --bare /var/lib/git/test-repo.git && chown -R git:git /var/lib/git/test-repo.git

EXPOSE 22 80

CMD ["/usr/sbin/sshd", "-D"]
