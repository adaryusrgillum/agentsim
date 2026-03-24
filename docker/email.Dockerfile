FROM alpine:3.18

RUN apk add --no-cache postfix dovecot

# Configure Postfix for local delivery
RUN echo "agentsim.local" > /etc/mailname
RUN postconf -e 'mydestination = $myhostname, localhost.$mydomain, localhost, $mydomain'
RUN postconf -e 'home_mailbox = Maildir/'
RUN postconf -e 'inet_interfaces = all'

# Create vmail user
RUN adduser -D vmail

EXPOSE 25 143

CMD ["sh", "-c", "postfix start && dovecot && tail -f /dev/null"]
