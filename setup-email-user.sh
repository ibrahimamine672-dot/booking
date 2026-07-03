#!/bin/bash
# ==========================================
# Create system user for contact@bookingg.buzz
# Run this on the VPS as root:
#   chmod +x setup-email-user.sh
#   sudo ./setup-email-user.sh
# ==========================================

set -e

USERNAME="contact"
DOMAIN="bookingg.buzz"
EMAIL="${USERNAME}@${DOMAIN}"

echo "Creating system user: $USERNAME for $EMAIL"

# Create user with home directory and bash shell
if id "$USERNAME" &>/dev/null; then
    echo "User $USERNAME already exists. Skipping creation."
else
    sudo useradd -m -s /bin/bash "$USERNAME"
    echo "User $USERNAME created."
fi

# Set password (you will be prompted)
echo ""
echo "Set password for $USERNAME (this is the IMAP/SMTP login password):"
sudo passwd "$USERNAME"

# Create Maildir structure
echo "Creating Maildir structure..."
sudo -u "$USERNAME" mkdir -p "/home/${USERNAME}/Maildir/{cur,new,tmp}"
sudo -u "$USERNAME" mkdir -p "/home/${USERNAME}/Maildir/.{Sent,Drafts,Trash,Junk}/{cur,new,tmp}"
sudo -u "$USERNAME" mkdir -p "/home/${USERNAME}/Maildir/.Spam/{cur,new,tmp}"
sudo chown -R "$USERNAME:$USERNAME" "/home/${USERNAME}/Maildir"

# Set directory permissions
sudo chmod -R 700 "/home/${USERNAME}/Maildir"

echo ""
echo "✅ Email user $EMAIL created and Maildir initialized."
echo ""
echo "Now restart Postfix and Dovecot:"
echo "  sudo systemctl restart postfix dovecot"
echo ""
echo "Test with:"
echo "  echo 'Test email body' | mail -s 'Test Subject' $EMAIL"
echo "  sudo doveadm mailbox list -u $USERNAME"
